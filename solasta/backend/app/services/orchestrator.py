# app/services/orchestrator.py
"""
Main Orchestrator Service
Coordinates all agents and manages the full execution lifecycle.
Goal -> Interpret -> Plan -> Execute -> Verify -> Replan (if needed) -> Complete
"""
import asyncio
import uuid
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.models import (
    Goal, Plan, Step, StepExecution, Log, AgentMessage,
    GoalStatus, StepStatus, ActionType
)
from app.agents.goal_interpreter import interpret_goal
from app.agents.planner import create_plan
from app.agents.executor import execute_step, ExecutionError
from app.agents.verifier import verify_step
from app.agents.replanner import replan_step
from app.websocket.manager import ws_manager

MAX_RETRIES = 2
MAX_REPLAN_ATTEMPTS = 3


def _gen_id() -> str:
    return str(uuid.uuid4())


class Orchestrator:
    def __init__(self, db: AsyncSession, goal_id: str):
        self.db = db
        self.goal_id = goal_id

    # ─── Helpers ──────────────────────────────────────────────────

    async def _log(self, agent: str, message: str, level: str = "INFO"):
        log = Log(
            id=_gen_id(),
            goal_id=self.goal_id,
            level=level,
            agent=agent,
            message=message,
        )
        self.db.add(log)
        await self.db.flush()
        await ws_manager.broadcast(
            self.goal_id,
            "log",
            {"agent": agent, "level": level, "message": message,
             "timestamp": datetime.utcnow().isoformat()},
        )

    async def _save_agent_message(self, msg: dict):
        am = AgentMessage(
            id=_gen_id(),
            goal_id=self.goal_id,
            protocol=msg.get("protocol", "ASI_ONE"),
            sender=msg.get("sender", ""),
            receiver=msg.get("receiver", ""),
            message_type=msg.get("message_type", ""),
            payload=msg.get("payload", {}),
        )
        self.db.add(am)
        await self.db.flush()

    async def _update_goal_status(self, status: GoalStatus, outcome: str | None = None):
        result = await self.db.execute(select(Goal).where(Goal.id == self.goal_id))
        goal = result.scalar_one()
        goal.status = status
        if outcome:
            goal.final_outcome = outcome
        goal.updated_at = datetime.utcnow()
        await self.db.flush()
        await ws_manager.broadcast(
            self.goal_id,
            "goal_status",
            {"status": status, "outcome": outcome},
        )

    async def _update_step_status(
        self, step: Step, status: StepStatus,
        output: dict | None = None, failure_reason: str | None = None
    ):
        step.status = status
        if output:
            step.actual_output = output
        if failure_reason:
            step.failure_reason = failure_reason
        step.updated_at = datetime.utcnow()
        await self.db.flush()
        await ws_manager.broadcast(
            self.goal_id,
            "step_update",
            {
                "step_id": step.id,
                "step_order": step.step_order,
                "description": step.description,
                "status": status,
                "retry_count": step.retry_count,
                "failure_reason": failure_reason,
                "actual_output": output,
            },
        )

    # ─── Main run ─────────────────────────────────────────────────

    async def run(self):
        """Full execution lifecycle."""
        result = await self.db.execute(select(Goal).where(Goal.id == self.goal_id))
        goal = result.scalar_one()

        try:
            # Phase 1: Interpret goal
            await self._log("GoalInterpreterAgent", f"Interpreting goal: {goal.raw_goal}")
            await self._update_goal_status(GoalStatus.PLANNING)

            structured_goal, interp_msg = await interpret_goal(goal.raw_goal)
            goal.structured_goal = structured_goal.model_dump()
            await self.db.flush()
            await self._save_agent_message(interp_msg)
            await self._log("GoalInterpreterAgent", f"Goal structured: {structured_goal.goal}")
            await ws_manager.broadcast(
                self.goal_id, "structured_goal", structured_goal.model_dump()
            )

            # Phase 2: Create plan
            await self._log("PlannerAgent", "Creating execution plan...")
            plan_output, plan_msg = await create_plan(structured_goal)
            await self._save_agent_message(plan_msg)

            plan = Plan(
                id=_gen_id(),
                goal_id=self.goal_id,
                version=1,
                is_active=True,
            )
            self.db.add(plan)
            await self.db.flush()

            steps: list[Step] = []
            for i, step_data in enumerate(plan_output.steps):
                step = Step(
                    id=_gen_id(),
                    plan_id=plan.id,
                    step_order=i + 1,
                    description=step_data.description,
                    action_type=step_data.action_type,
                    input_schema=step_data.input_schema,
                    expected_output_schema=step_data.expected_output_schema,
                    depends_on=step_data.depends_on,
                    status=StepStatus.PENDING,
                )
                self.db.add(step)
                steps.append(step)

            await self.db.flush()
            await self._log("PlannerAgent", f"Plan created with {len(steps)} steps")
            await ws_manager.broadcast(
                self.goal_id,
                "plan_created",
                {
                    "plan_id": plan.id,
                    "step_count": len(steps),
                    "steps": [
                        {
                            "id": s.id,
                            "step_order": s.step_order,
                            "description": s.description,
                            "action_type": s.action_type,
                            "depends_on": s.depends_on,
                            "status": s.status,
                        }
                        for s in steps
                    ],
                },
            )

            # Phase 3: Execute steps
            await self._update_goal_status(GoalStatus.EXECUTING)
            await self._execute_plan(steps, goal)

        except Exception as e:
            await self._log("Orchestrator", f"Unrecoverable error: {str(e)}", "ERROR")
            await self._update_goal_status(GoalStatus.FAILED, f"Unrecoverable: {str(e)}")
            raise

    async def _execute_plan(self, steps: list[Step], goal: Goal):
        """Execute all steps in dependency order using multi-pass loop."""
        completed_ids: set[str] = set()

        # Map both "step_1" and raw order numbers to UUIDs
        logical_to_uuid: dict[str, str] = {}
        for s in steps:
            logical_to_uuid[f"step_{s.step_order}"] = s.id
            logical_to_uuid[str(s.step_order)] = s.id
            logical_to_uuid[s.id] = s.id

        replan_count = 0

        # Keep looping until all steps are in a terminal state
        max_passes = len(steps) * 3  # safety cap
        passes = 0

        while passes < max_passes:
            passes += 1
            pending_steps = [
                s for s in steps
                if s.status == StepStatus.PENDING
            ]

            if not pending_steps:
                break  # all steps done

            made_progress = False

            for step in pending_steps:
                # Resolve deps to UUIDs
                resolved_deps = [
                    logical_to_uuid.get(d, logical_to_uuid.get(f"step_{d}", d))
                    for d in (step.depends_on or [])
                ]

                # Check if any dep failed — if so skip this step
                dep_statuses = {s.id: s.status for s in steps}
                failed_deps = [
                    d for d in resolved_deps
                    if dep_statuses.get(d) in (StepStatus.FAILED, StepStatus.SKIPPED)
                ]
                if failed_deps:
                    await self._log(
                        "Orchestrator",
                        f"Step {step.step_order} skipped — dependency failed",
                        "WARN",
                    )
                    await self._update_step_status(step, StepStatus.SKIPPED)
                    made_progress = True
                    continue

                # Check if all deps completed
                unmet = [d for d in resolved_deps if d not in completed_ids]
                if unmet:
                    continue  # deps not ready yet

                # All deps met — execute this step
                await self._execute_single_step(step, goal, steps, replan_count)
                made_progress = True

                if step.status == StepStatus.COMPLETED:
                    completed_ids.add(step.id)
                elif step.status == StepStatus.FAILED:
                    if replan_count >= MAX_REPLAN_ATTEMPTS:
                        await self._update_goal_status(
                            GoalStatus.FAILED,
                            f"Max replan attempts reached at step {step.step_order}",
                        )
                        return
                    replan_count += 1
                    # Step is now PENDING again after replanning — will retry next pass

            if not made_progress:
                # Nothing executed this pass — circular dep or all blocked
                await self._log(
                    "Orchestrator",
                    "No progress made — possible circular dependency or all steps blocked",
                    "WARN",
                )
                break

        await self._update_goal_status(
            GoalStatus.COMPLETED,
            self._build_final_outcome(steps),
        )
        await self._log("Orchestrator", "🎉 Goal execution completed successfully!")

    async def _execute_single_step(
        self,
        step: Step,
        goal: Goal,
        all_steps: list[Step],
        replan_count: int,
    ):
        """Execute one step with retry and replan logic."""
        for attempt in range(MAX_RETRIES + 1):
            step.retry_count = attempt
            await self._update_step_status(step, StepStatus.IN_PROGRESS)
            await self._log(
                "ExecutionAgent",
                f"Executing step {step.step_order}: {step.description} (attempt {attempt + 1})",
            )

            exec_record = StepExecution(
                id=_gen_id(),
                step_id=step.id,
                attempt_number=attempt + 1,
                started_at=datetime.utcnow(),
                status=StepStatus.IN_PROGRESS,
            )
            self.db.add(exec_record)
            await self.db.flush()

            try:
                output, exec_msg = await execute_step(step, self.goal_id)
                await self._save_agent_message(exec_msg)

                # Verify
                passed, reason, verify_msg = await verify_step(step, output)
                await self._save_agent_message(verify_msg)
                await self._log(
                    "VerificationAgent",
                    f"Step {step.step_order} verification: {'✓ PASSED' if passed else '✗ FAILED'} — {reason}",
                )

                exec_record.completed_at = datetime.utcnow()
                exec_record.output = output
                exec_record.verification_passed = passed
                exec_record.status = StepStatus.COMPLETED if passed else StepStatus.FAILED
                await self.db.flush()

                if passed:
                    await self._update_step_status(step, StepStatus.COMPLETED, output=output)
                    return
                else:
                    # Verification failed → treat as execution failure
                    raise ExecutionError(f"Verification failed: {reason}")

            except ExecutionError as e:
                err = str(e)
                await self._log(
                    "ExecutionAgent",
                    f"Step {step.step_order} failed (attempt {attempt + 1}): {err}",
                    "WARN",
                )
                exec_record.error_message = err
                exec_record.status = StepStatus.FAILED
                exec_record.completed_at = datetime.utcnow()
                await self.db.flush()

                if attempt < MAX_RETRIES:
                    await self._log(
                        "ExecutionAgent",
                        f"Retrying step {step.step_order}...",
                    )
                    await asyncio.sleep(1)
                    continue

                # All retries exhausted → replan
                await self._update_step_status(step, StepStatus.FAILED, failure_reason=err)
                await self._trigger_replan(step, err, goal)
                return

    async def _trigger_replan(self, failed_step: Step, reason: str, goal: Goal):
        """Call the replanner to generate an alternative step."""
        await self._log(
            "ReplannerAgent",
            f"Replanning step {failed_step.step_order}: {reason}",
            "WARN",
        )
        goal_context = (
            goal.structured_goal.get("goal", goal.raw_goal)
            if goal.structured_goal else goal.raw_goal
        )
        new_step_data, replan_msg = await replan_step(failed_step, reason, goal_context)
        await self._save_agent_message(replan_msg)

        # Update failed step in-place with replanned content
        failed_step.description = new_step_data["description"]
        failed_step.action_type = new_step_data["action_type"]
        failed_step.input_schema = new_step_data.get("input_schema", {})
        failed_step.expected_output_schema = new_step_data.get("expected_output_schema", {})
        failed_step.status = StepStatus.PENDING
        failed_step.failure_reason = None
        failed_step.retry_count = 0
        failed_step.is_replanned = True
        await self.db.flush()

        await self._log(
            "ReplannerAgent",
            f"✓ Replanned step {failed_step.step_order}: {failed_step.description}",
        )
        await ws_manager.broadcast(
            self.goal_id,
            "step_replanned",
            {
                "step_id": failed_step.id,
                "step_order": failed_step.step_order,
                "new_description": failed_step.description,
                "new_action_type": failed_step.action_type,
                "reasoning": new_step_data.get("replanning_reasoning", ""),
            },
        )

    def _build_final_outcome(self, steps: list[Step]) -> str:
        completed = sum(1 for s in steps if s.status == StepStatus.COMPLETED)
        replanned = sum(1 for s in steps if s.is_replanned)
        return (
            f"Goal completed successfully. "
            f"{completed}/{len(steps)} steps completed. "
            f"{replanned} step(s) required replanning."
        )

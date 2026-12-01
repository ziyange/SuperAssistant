CREATE INDEX work_items_task_identity ON work_items(task_id, work_item_id, agent_id, function_id);
CREATE INDEX execution_attempts_work_identity ON execution_attempts(work_item_id, attempt_id, state);

-- Immutable request identity only. Decision, Attempt and Outbox retain all state.
CREATE TABLE decision_request_bindings (
  decision_id TEXT PRIMARY KEY NOT NULL REFERENCES decisions(decision_id),
  attempt_id TEXT NOT NULL REFERENCES execution_attempts(attempt_id),
  session_hash TEXT NOT NULL CHECK(length(session_hash)=64 AND session_hash NOT GLOB '*[^0-9a-f]*'),
  request_hash TEXT NOT NULL CHECK(length(request_hash)=64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
  payload_hash TEXT NOT NULL CHECK(length(payload_hash)=64 AND payload_hash NOT GLOB '*[^0-9a-f]*'),
  authority_hash TEXT NOT NULL CHECK(length(authority_hash)=64 AND authority_hash NOT GLOB '*[^0-9a-f]*'),
  created_at TEXT NOT NULL,
  UNIQUE(session_hash,request_hash)
);

CREATE TRIGGER decision_request_binding_scope BEFORE INSERT ON decision_request_bindings
WHEN NOT EXISTS (
  SELECT 1 FROM decisions d JOIN execution_attempts a ON a.attempt_id=NEW.attempt_id AND a.work_item_id=d.work_item_id
  JOIN work_items w ON w.work_item_id=a.work_item_id AND w.task_id=d.task_id
  JOIN tasks t ON t.task_id=w.task_id AND t.workspace_id=d.workspace_id AND t.project_id=d.project_id
  JOIN workspaces ws ON ws.workspace_id=t.workspace_id AND ws.owner_id='local-owner' AND ws.status='ACTIVE'
  JOIN projects pr ON pr.project_id=t.project_id AND pr.workspace_id=t.workspace_id AND pr.status='ACTIVE'
  JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id
    AND r.workspace_id=t.workspace_id AND r.project_id=t.project_id AND r.source_kind='LEGACY'
  WHERE d.decision_id=NEW.decision_id AND d.status='OPEN' AND d.level='L3'
    AND t.state IN ('QUEUED','RUNNING') AND a.state IN ('RUNNING','WAITING_USER','WAITING_INPUT')
    AND NOT EXISTS (SELECT 1 FROM protected_execution_bindings b WHERE b.task_id=t.task_id
      OR b.work_item_id=w.work_item_id OR b.attempt_id=a.attempt_id OR b.grant_id=t.authorization_grant_id)
)
BEGIN SELECT RAISE(ABORT,'Decision request scope rejected'); END;

CREATE TRIGGER decision_request_binding_no_replace BEFORE INSERT ON decision_request_bindings
WHEN EXISTS (SELECT 1 FROM decision_request_bindings b WHERE b.decision_id=NEW.decision_id
  OR (b.session_hash=NEW.session_hash AND b.request_hash=NEW.request_hash))
BEGIN SELECT RAISE(ABORT,'Decision request binding is immutable'); END;
CREATE TRIGGER decision_request_binding_no_update BEFORE UPDATE ON decision_request_bindings
BEGIN SELECT RAISE(ABORT,'Decision request binding is immutable'); END;
CREATE TRIGGER decision_request_binding_no_delete BEFORE DELETE ON decision_request_bindings
BEGIN SELECT RAISE(ABORT,'Decision request binding is immutable'); END;

CREATE TRIGGER bound_decision_identity_immutable BEFORE UPDATE ON decisions
WHEN EXISTS (SELECT 1 FROM decision_request_bindings b WHERE b.decision_id=OLD.decision_id)
  AND (NEW.decision_id IS NOT OLD.decision_id OR NEW.workspace_id IS NOT OLD.workspace_id
    OR NEW.project_id IS NOT OLD.project_id OR NEW.task_id IS NOT OLD.task_id
    OR NEW.work_item_id IS NOT OLD.work_item_id OR NEW.question IS NOT OLD.question
    OR NEW.level IS NOT OLD.level OR NEW.fingerprint IS NOT OLD.fingerprint OR NEW.created_at IS NOT OLD.created_at)
BEGIN SELECT RAISE(ABORT,'Bound Decision identity is immutable'); END;

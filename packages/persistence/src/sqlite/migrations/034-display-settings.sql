CREATE TABLE desktop_display_settings (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 2147483647),
 time_zone TEXT NOT NULL CHECK(length(time_zone) BETWEEN 1 AND 64),
 modified_by TEXT NOT NULL CHECK(modified_by='local-owner'),
 modified_at TEXT NOT NULL
);
CREATE TABLE desktop_display_setting_changes (
 revision INTEGER PRIMARY KEY CHECK(revision BETWEEN 1 AND 2147483647),
 previous_revision INTEGER NOT NULL CHECK(previous_revision=revision-1),
 before_time_zone TEXT NOT NULL CHECK(length(before_time_zone) BETWEEN 1 AND 64),
 time_zone TEXT NOT NULL CHECK(length(time_zone) BETWEEN 1 AND 64),
 actor TEXT NOT NULL CHECK(actor='local-owner'),
 changed_at TEXT NOT NULL
);
CREATE TRIGGER display_change_no_update BEFORE UPDATE ON desktop_display_setting_changes
 BEGIN SELECT RAISE(ABORT,'Display history is immutable'); END;
CREATE TRIGGER display_change_no_delete BEFORE DELETE ON desktop_display_setting_changes
 BEGIN SELECT RAISE(ABORT,'Display history is immutable'); END;
CREATE TRIGGER display_change_no_replace BEFORE INSERT ON desktop_display_setting_changes
 WHEN EXISTS(SELECT 1 FROM desktop_display_setting_changes WHERE revision=NEW.revision)
 BEGIN SELECT RAISE(ABORT,'Display history is immutable'); END;

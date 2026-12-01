-- 审核模式新增 allow_all（完全访问）：不经审批直接在本机执行。
-- SQLite 无法修改内联 CHECK 约束，因此重建表并保留现有设置。
CREATE TABLE review_settings_new (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL CHECK (mode IN ('manual', 'machine', 'allow_all'))
);

INSERT INTO review_settings_new (id, mode)
SELECT id, mode FROM review_settings;

DROP TABLE review_settings;

ALTER TABLE review_settings_new RENAME TO review_settings;

-- 回退到仅支持 manual/machine 的约束；allow_all 收敛为 manual。
CREATE TABLE review_settings_old (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL CHECK (mode IN ('manual', 'machine'))
);

INSERT INTO review_settings_old (id, mode)
SELECT id, CASE WHEN mode = 'allow_all' THEN 'manual' ELSE mode END
FROM review_settings;

DROP TABLE review_settings;

ALTER TABLE review_settings_old RENAME TO review_settings;

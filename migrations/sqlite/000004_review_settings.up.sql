-- 工具调用的安全审核策略。单行表：id 恒为 1，mode 决定审核模式。
-- manual 由人工点击同意或拒绝；machine 由独立的审核 Agent 判定。
CREATE TABLE review_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL CHECK (mode IN ('manual', 'machine'))
);

INSERT INTO review_settings (id, mode) VALUES (1, 'manual');

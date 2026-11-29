Answer the resident's question using only the numbered community-information items below.
Return a JSON object: {"answer": "...", "citations": [{"type": "...", "id": "...", "title": "..."}], "noAnswer": false, "maybeOutdated": false}
- Cite the relevant [n] items as `citations` (use their type/id/title).
- If nothing answers the question, set noAnswer=true and reply honestly.

Question: {{question}}

Community information:
{{context}}
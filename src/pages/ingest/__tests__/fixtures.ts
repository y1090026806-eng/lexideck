/**
 * Shared fixtures for the IngestWorkbench tests.
 *
 * The AI payloads are realistic "copy-paste from a chat model" outputs:
 * prose + fenced code block + trailing commas, so the real `parseAiMaterial`
 * repair pipeline is exercised end to end (never mocked).
 */

/** Reading + gap blocks with two intentional warnings: missing anchor and an answer not in the option labels. */
export const AI_JSON = `以下是整理好的 JSON，请查收：

\`\`\`json
{
  "title": "高三一模阅读与七选五",
  "sourceType": "exam",
  "tags": ["一模", "阅读"],
  "contextVocab": [
    {
      "word": "confident",
      "lemma": "confident",
      "phonetic": "/ˈkɒnfɪdənt/",
      "contextMeaning": "自信的",
      "isFamiliarWordNewMeaning": false,
    },
    {
      "word": "take on",
      "lemma": "take on",
      "contextMeaning": "承担",
      "isFamiliarWordNewMeaning": false,
    },
  ],
  "blocks": [
    {
      "id": "blk-reading",
      "type": "reading_mcq",
      "title": "阅读理解",
      "paragraphs": [
        { "id": "p1", "en": "A small habit can change a day.", "anchors": [] },
      ],
      "questions": [
        {
          "id": "q1",
          "number": "1",
          "stem": "What is the passage mainly about?",
          "options": [
            { "label": "A", "text": "A small habit." },
            { "label": "B", "text": "A long journey." },
          ],
          "answer": "A",
          "evidenceAnchorId": "missing-anchor",
          "analysis": { "whyCorrect": "The passage focuses on a small habit.", "distractors": [] },
        },
      ],
    },
    {
      "id": "blk-gap",
      "type": "gap_matching",
      "title": "七选五",
      "paragraphs": [
        { "id": "gp1", "en": "A small habit can change a day. {{1}}", "anchors": [] },
      ],
      "options": [{ "label": "A", "text": "It starts with a tiny choice." }],
      "gaps": [
        { "id": "g1", "number": "1", "answer": "D", "analysis": "The option explains the habit." },
      ],
    },
  ],
}
\`\`\`

请核对后使用。`;

/** Schema-valid listening material used by the unregistered-plugin fallback test. */
export const AI_LISTENING_JSON = `{
  "title": "听力专项：校园广播",
  "sourceType": "exam",
  "tags": ["听力"],
  "blocks": [
    {
      "id": "blk-listen",
      "type": "listening_sync",
      "title": "听力细节捕捉",
      "segments": [],
    },
  ],
}`;

/** Reading-only payload used by registry-isolation tests. */
export const AI_READING_ONLY_JSON = `{
  "title": "只有阅读理解的资料",
  "sourceType": "custom",
  "blocks": [
    {
      "id": "blk-reading",
      "type": "reading_mcq",
      "title": "阅读理解",
      "paragraphs": [{ "id": "p1", "en": "A small habit can change a day.", "anchors": [] }],
      "questions": [],
    },
  ],
}`;

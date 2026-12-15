/**
 * Fixtures for the Task 06.2 full-app E2E specs (schemas, JSON upload samples).
 *
 * Kept separate from `e2e-062-harness.tsx` so every file stays well under the
 * 300-physical-line ceiling. No mocks: these are plain schema-valid inputs.
 */
import type { Material } from '../../core/schema';
import { MaterialSchema } from '../../core/schema/material';

export const DESTINATION_MATERIAL_ID = 'e2e-062-destination';
export const UPLOAD_MATERIAL_ID = 'e2e-062-upload';
export const E2E_CLASS_ID = 'e2e-062-class';
export const DESTINATION_QUOTE =
  'The small town has become a popular destination for the spring trip.';
export const DESTINATION_MEANING = '目的地；终点';
export const DESTINATION_PHONETIC = '/ˌdestɪˈneɪʃn/';
export const DESTINATION_NOTE = 'a popular destination for visitors';

/** Schema-valid reading material whose passage contains the word `destination`. */
export function destinationMaterial(): Material {
  return MaterialSchema.parse({
    id: DESTINATION_MATERIAL_ID,
    title: '春游目的地（备课自定义）',
    sourceType: 'exam',
    tags: ['e2e', '062'],
    contextVocab: [],
    blocks: [
      {
        id: 'destination-block',
        type: 'reading_mcq',
        title: '阅读理解：A Spring Trip',
        subtitle: '春游目的地',
        structureNodes: [],
        keyExpressions: [],
        paragraphs: [
          {
            id: 'dp-1',
            en: DESTINATION_QUOTE,
            zh: '这个小镇已成为春游的热门目的地。',
            anchors: [],
          },
          {
            id: 'dp-2',
            en: 'Students take care of the garden after class.',
            zh: '学生们课后照料菜园。',
            anchors: [],
          },
        ],
        questions: [
          {
            id: 'dp-q1',
            number: '1',
            stem: 'Where does the spring trip go?',
            options: [
              { label: 'A', text: 'The small town.' },
              { label: 'B', text: 'The city.' },
              { label: 'C', text: 'The beach.' },
              { label: 'D', text: 'The mountain.' },
            ],
            answer: 'A',
            knowledgeTag: 'reading_detail',
            analysis: {
              whyCorrect: 'The passage says the small town is the destination for the trip.',
              distractors: [],
            },
          },
        ],
      },
    ],
    createdAt: 1,
    updatedAt: 1,
  });
}

/** Fenced, trailing-comma AI-style output with a numeric question `number` and no ids. */
export const UPLOAD_JSON = `以下是我整理好的 JSON，请查收：

\`\`\`json
{
  "id": "${UPLOAD_MATERIAL_ID}",
  "title": "AI 精讲：春游目的地",
  "sourceType": "exam",
  "tags": ["春游", "阅读理解"],
  "contextVocab": [
    {
      "word": "destination",
      "lemma": "destination",
      "phonetic": "${DESTINATION_PHONETIC}",
      "contextMeaning": "${DESTINATION_MEANING}",
      "isFamiliarWordNewMeaning": false,
    },
  ],
  "blocks": [
    {
      "id": "upload-reading",
      "type": "reading_mcq",
      "title": "阅读理解：春游目的地",
      "paragraphs": [
        { "id": "up-1", "en": "${DESTINATION_QUOTE}", "anchors": [] },
      ],
      "questions": [
        {
          "number": 1,
          "stem": "Where does the spring trip go?",
          "options": [
            { "label": "A", "text": "The small town." },
            { "label": "B", "text": "The city." },
            { "label": "C", "text": "The beach." },
            { "label": "D", "text": "The mountain." },
          ],
          "answer": "A",
          "knowledgeTag": "reading_detail",
          "analysis": { "whyCorrect": "The passage names the small town.", "distractors": [], },
        },
      ],
    },
  ],
}
\`\`\`

核对无误后使用。`;

/** Build a browser File the same way the hidden `<input type="file">` receives it. */
export function jsonFile(name: string, content: string, type = 'application/json'): File {
  return new File([content], name, { type });
}

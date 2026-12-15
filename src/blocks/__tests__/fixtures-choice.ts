import { InlineChoiceBlockSchema } from '../../core/schema/material';
import { zhOptions } from './fixture-builders';

export const CHOICE_P1 =
  'I felt {{21}} before the speech, but I knew it was {{22}} to stay calm.';
export const CHOICE_P2 = '{{23}} I was nervous, I finished the talk and felt proud.';
export const CHOICE_P3 = 'My teacher said the experience was {{24}} for my growth.';

/** Plain texts rendered by the choice views: every gap becomes `____`. */
export const CHOICE_P1_PLAIN = 'I felt ____ before the speech, but I knew it was ____ to stay calm.';
export const CHOICE_P2_PLAIN = '____ I was nervous, I finished the talk and felt proud.';
export const CHOICE_P3_PLAIN = 'My teacher said the experience was ____ for my growth.';

/** Inline-choice fixture: blanks 21-24, unrated choice-b4, paragraph p1 holds two blanks. */
export const choiceBlock = InlineChoiceBlockSchema.parse({
  id: 'choice-block-1',
  type: 'inline_choice',
  title: '语境选词：A Nervous Speech',
  subtitle: 'Unit 4 语境选词',
  paragraphs: [
    { id: 'p1', en: CHOICE_P1, zh: '演讲前我感到很紧张，但我知道保持冷静很重要。' },
    { id: 'p2', en: CHOICE_P2, zh: '尽管我很紧张，我还是完成了演讲并感到自豪。' },
    { id: 'p3', en: CHOICE_P3, zh: '老师说这次经历对我的成长很有价值。' },
  ],
  blanks: [
    {
      id: 'choice-b1',
      number: '21',
      answer: 'B',
      knowledgeTag: 'vocab_context',
      clue: 'My hands were shaking and I could hardly breathe.',
      options: zhOptions(
        ['A', 'tired', '疲惫的'],
        ['B', 'nervous', '紧张的'],
        ['C', 'excited', '兴奋的'],
        ['D', 'calm', '平静的'],
      ),
    },
    {
      id: 'choice-b2',
      number: '22',
      answer: 'C',
      knowledgeTag: 'reading_inference',
      clue: 'Everyone told me that staying calm mattered most.',
      options: zhOptions(
        ['A', 'possible', '可能的'],
        ['B', 'impossible', '不可能的'],
        ['C', 'important', '重要的'],
        ['D', 'easy', '容易的'],
      ),
    },
    {
      id: 'choice-b3',
      number: '23',
      answer: 'A',
      knowledgeTag: 'grammar_function_word',
      clue: '',
      options: zhOptions(
        ['A', 'Although', '尽管'],
        ['B', 'Because', '因为'],
        ['C', 'Unless', '除非'],
        ['D', 'Until', '直到'],
      ),
    },
    {
      id: 'choice-b4',
      number: '24',
      answer: 'A',
      knowledgeTag: 'vocab_context',
      clue: 'My teacher smiled and said I had grown a lot.',
      options: zhOptions(
        ['A', 'valuable', '有价值的'],
        ['B', 'useless', '无用的'],
        ['C', 'boring', '无聊的'],
        ['D', 'strange', '奇怪的'],
      ),
    },
  ],
});

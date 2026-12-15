import { ERROR_TEXT_CLASS, SUCCESS_TEXT_CLASS } from './styles';

export interface FeedbackNoteProps {
  /** `success` renders a polite status region, `error` an assertive alert. */
  tone: 'success' | 'error';
  testId: string;
  text: string;
}

/** Inline save feedback shared by the prep tabs (keeps testids/roles uniform). */
export function FeedbackNote({ tone, testId, text }: FeedbackNoteProps) {
  if (tone === 'success') {
    return (
      <p data-testid={testId} role="status" aria-live="polite" className={SUCCESS_TEXT_CLASS}>
        {text}
      </p>
    );
  }
  return (
    <p data-testid={testId} role="alert" className={ERROR_TEXT_CLASS}>
      {text}
    </p>
  );
}

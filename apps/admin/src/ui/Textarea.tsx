import type { TextareaHTMLAttributes } from 'react';
import { controlClass } from './cx';

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  error?: boolean;
};

/**
 * 多行純文字。HTML 欄位（`FieldDef.type === 'html'`）不用這支，改用
 * `components/RichTextEditor`（TipTap）；那裡的「HTML 原始碼」模式才用到這個元件。
 */
export function Textarea({ error, className, rows = 4, ...rest }: TextareaProps) {
  return <textarea rows={rows} className={controlClass(error, className)} {...rest} />;
}

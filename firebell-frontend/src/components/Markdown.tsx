import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/cn';

const remarkPlugins = [remarkGfm];
const rehypePlugins = [rehypeSanitize];

/** Markdown from users. Raw HTML is dropped and the result sanitized. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('prose-fb', className)}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={{
          a: ({ node: _node, ...props }) => (
            <a {...props} target="_blank" rel="noreferrer noopener" />
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

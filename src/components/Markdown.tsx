import 'katex/dist/katex.min.css'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'

const components: Components = {
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  // Remote pictures would not work offline and would contact other sites, so show a link instead.
  img: ({ src, alt }) => <a href={typeof src === 'string' ? src : undefined} target="_blank" rel="noopener noreferrer">{alt || 'Picture'}</a>,
}

/** Markdown with math. Raw HTML is not enabled. Loaded only where needed because KaTeX is large. */
export default function Markdown({ text }: { text: string }) {
  return (
    <div className="lesson">
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={components}>{text}</ReactMarkdown>
    </div>
  )
}

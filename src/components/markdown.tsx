import { useId } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";

type MarkdownProps = {
  content: string;
  thumbnail?: boolean;
};

export function Markdown({ content, thumbnail = false }: MarkdownProps) {
  const instanceId = useId();
  const idPrefix = `markdown-${instanceId.replace(/[^a-zA-Z0-9_-]/g, "")}-`;

  const components: Components = {
    a({ children, href, node: _node, ...props }) {
      if (thumbnail) return <span>{children}</span>;

      // Sanitization namespaces IDs; fragment links must use the same namespace.
      const isFragment = href?.startsWith("#");
      const destination = href && isFragment ? `#${idPrefix}${href.slice(1)}` : href;

      return (
        <a
          {...props}
          href={destination}
          target={isFragment ? undefined : "_blank"}
          rel={isFragment ? undefined : "noopener noreferrer"}
        >
          {children}
        </a>
      );
    },
    img({ alt, node: _node, ...props }) {
      if (thumbnail) {
        return (
          <span
            className="markdown-image-placeholder"
            role="img"
            aria-label={alt || "Image"}
          >
            <span aria-hidden="true">▧ </span>
            {alt || "Image"}
          </span>
        );
      }

      // Markdown images can point to arbitrary hosts, so use native lazy loading.
      // eslint-disable-next-line @next/next/no-img-element
      return <img {...props} alt={alt || ""} loading="lazy" decoding="async" />;
    },
    ...(thumbnail
      ? {
          input: ({ checked }) => <span aria-hidden="true">{checked ? "☑" : "☐"}</span>,
          details: ({ children }) => <div>{children}</div>,
          summary: ({ children }) => <span>{children}</span>,
        } satisfies Components
      : {}),
  };

  return (
    <div className={`markdown-body${thumbnail ? " markdown-thumbnail" : ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        remarkRehypeOptions={{ clobberPrefix: "" }}
        rehypePlugins={[
          rehypeRaw,
          [rehypeSanitize, { ...defaultSchema, clobberPrefix: idPrefix }],
          rehypeHighlight,
        ]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

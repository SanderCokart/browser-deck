// Typing these from their files would build a type of thousands of members.
declare module "lucide-static/icon-nodes.json" {
  const nodes: Record<string, [tag: string, attributes: Record<string, string | number>][]>;
  export default nodes;
}
declare module "lucide-static/tags.json" {
  const tags: Record<string, string[]>;
  export default tags;
}
declare module "unicode-emoji-json/data-by-emoji.json" {
  const emoji: Record<string, { name: string; group: string }>;
  export default emoji;
}

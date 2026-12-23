/** The parts of dsh's shared browser components used here. Their package publishes no types for plugins outside dsh. */
declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  export const MarkdownText: React.ComponentType<{
    text: string
    labels: { code: { copyLabel: string, copiedLabel: string }, footnotes: string }
  }>
}

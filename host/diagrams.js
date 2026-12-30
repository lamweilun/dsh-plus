import { featureEnabled } from './features.js'

const DIAGRAM_PROMPT = [
  '## HTML diagrams',
  '',
  'When the user asks for a diagram, or a visual makes the answer clearer than text, include a fenced code block whose language is `html-diagram`. The body is one self-contained HTML document or fragment with its CSS and SVG inline. Do not use scripts, form submission, links, `href`/`xlink:href` references, HTML templates, SVG animation, or URL-based resources; `data:` URLs are allowed for images, fonts, and media in `src` or CSS. The info string may set the frame height, for example `html-diagram height=360` (80–1200 pixels, default 320). DSH shows it as a static frame in DSH Desktop and the web GUI after the reply settles; other clients show the code. Keep the block under 256 KiB. Do not use this language for ordinary HTML or SVG code examples.',
].join('\n')

/**
 * Register the model guidance for the Rich diagrams feature.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 */
export function registerDiagramGuidance(ctx, config) {
  ctx.inject(['systemPrompt'], scope => {
    scope.systemPrompt.section({
      name: 'dsh-plus:html-diagrams',
      order: 150,
      interpolate: false,
      text: () => featureEnabled(config, 'richDiagrams') ? DIAGRAM_PROMPT : '',
      retirement: 'The dsh-plus diagram instructions no longer apply.',
    })
  })
}

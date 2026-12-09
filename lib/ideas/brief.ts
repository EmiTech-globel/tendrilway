import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import {z} from 'zod'
import type {Brief} from './types'

const MODEL = process.env.IDEAS_MODEL || 'claude-sonnet-5-5'
const CHUNK = 5

const BriefZ = z.object({
  clusterId: z.number().int(),
  title: z.string().min(8).max(90),
  subtitle: z.string().max(160),
  audience: z.string().min(5),
  problem: z.string().min(10),
  promise: z.string().min(10),
  angle: z.string().min(10),
  chapters: z.array(z.object({title: z.string(), blurb: z.string(), deliverable: z.string()})).min(5).max(12),
  priceUsd: z.number().min(5).max(60),
  sensitivity: z.enum(['none', 'emotional', 'medical', 'financial', 'legal']),
  caution: z.string(),
})
const OutZ = z.object({ideas: z.array(BriefZ)})

const TOOL: Anthropic.Tool = {
  name: 'submit_ideas',
  description: 'Submit one original PDF guide brief per cluster.',
  input_schema: {
    type: 'object',
    properties: {
      ideas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            clusterId: {type: 'integer'},
            title: {type: 'string'},
            subtitle: {type: 'string'},
            audience: {type: 'string'},
            problem: {type: 'string'},
            promise: {type: 'string'},
            angle: {type: 'string'},
            chapters: {
              type: 'array',
              items: {type: 'object', properties: {title: {type: 'string'}, blurb: {type: 'string'}, deliverable: {type: 'string'}}, required: ['title', 'blurb', 'deliverable']},
            },
            priceUsd: {type: 'number'},
            sensitivity: {type: 'string', enum: ['none', 'emotional', 'medical', 'financial', 'legal']},
            caution: {type: 'string'},
          },
          required: ['clusterId', 'title', 'subtitle', 'audience', 'problem', 'promise', 'angle', 'chapters', 'priceUsd', 'sensitivity', 'caution'],
        },
      },
    },
    required: ['ideas'],
  },
}

const SYSTEM = `You design original PDF guides for a small digital store. You receive clusters of real search queries that people type when they have a problem. For each cluster, write one guide brief.

Rules:
- The title is specific, plain-spoken and problem-first. It names the reader's situation and the outcome. No generic "Ultimate Guide", "101", "Made Easy" or "Essentials" titles.
- Every title and structure must be your own. Do not reuse or imitate any known book, course, product or brand title. No brand names, trademarks or celebrity names anywhere.
- "problem" is one or two sentences in the reader's own words, at the moment they are searching.
- "angle" says what typical free articles and generic guides leave out, described as formats and structure (a day-by-day plan, word-for-word scripts, a decision tree, a tracker, a checklist). Do not name or describe competitors.
- Each chapter has a one-line blurb and one concrete deliverable the reader can use (script, checklist, template, tracker, worksheet).
- Never invent statistics, studies, quotes, testimonials or results. Never promise medical, legal, financial or emotional outcomes.
- sensitivity: classify honestly. For anything other than "none", "caution" states the tone required, the claims to avoid, and when the guide must point the reader to a professional (vet, doctor, counsellor, lawyer, accountant). For "none", caution is an empty string.
- priceUsd is a realistic digital-guide price between 7 and 39.
- Return exactly one idea per cluster, using the clusterId given.`

async function one(client: Anthropic, niche: string, topic: string | undefined, clusters: {id: number; keywords: string[]}[]): Promise<z.infer<typeof BriefZ>[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: {type: 'tool', name: TOOL.name},
      messages: [
        {
          role: 'user',
          content: `Niche: ${niche}${topic ? `\nTopic focus: ${topic}` : ''}\n\nClusters (each is a group of related real search queries):\n${JSON.stringify(clusters)}`,
        },
      ],
    })
    const block = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
    const parsed = OutZ.safeParse(block?.input)
    if (parsed.success) return parsed.data.ideas.filter((i) => clusters.some((c) => c.id === i.clusterId))
  }
  return []
}

export async function writeBriefs(clusters: {id: number; keywords: string[]}[], niche: string, topic?: string): Promise<Map<number, Brief>> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ai_not_configured')
  const client = new Anthropic() // reads ANTHROPIC_API_KEY
  const chunks: typeof clusters[] = []
  for (let i = 0; i < clusters.length; i += CHUNK) chunks.push(clusters.slice(i, i + CHUNK))
  const results = (await Promise.all(chunks.map((c) => one(client, niche, topic, c)))).flat()
  const out = new Map<number, Brief>()
  for (const {clusterId, ...brief} of results) if (!out.has(clusterId)) out.set(clusterId, brief)
  return out
}

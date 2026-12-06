# jaysystems.dev

## Purpose

JaySystems is Jay's commercial and professional home. Its primary public purpose is to help prospective customers recognize an operational problem Jay can solve, understand a bounded engagement, inspect credible evidence, and initiate a conversation.

The primary audience is small HVAC, mechanical, and field-service contractors with repetitive administrative work or unreliable field-to-office handoffs. Technical teams needing private AI and reliable workflows are secondary. Personal writing, research, Scripture/creative work, and the engineering library remain accessible as secondary depth, not competing primary offers.

## Positioning

Jay helps service contractors reduce repetitive administrative work and improve operational handoffs using practical software and carefully scoped automation. Lead with customer problems such as intake, dispatch, inventory, job closeout and reporting rather than AI architectures.

Three engagement types:

- Workflow Review: map a recurring bottleneck and propose a prioritized implementation roadmap.
- Operations Automation Pilot: implement and verify one agreed workflow with explicit scope, acceptance criteria and handover.
- Private AI & Workflow Engineering: scoped private/local AI workflows, evaluation and human approval boundaries for technical teams when appropriate.

The existing free 20-minute workflow review and email inquiry mechanism are the primary next action unless Jay approves another booking destination. Do not promise prices, timelines, integrations, privacy guarantees or savings without evidence or agreement.

Jay's HVAC/construction experience, business administration education and software work establish relevant background. Engineering demonstrations are not paid client case studies. Distinguish demonstrated capabilities from hypothetical outcomes. The offer is not evidence of validated demand.

## Design direction

Evolve the existing Systems Observatory visual language toward a more human, editorial identity. Preserve useful established design and technical credibility without freezing the homepage as an engineering portfolio.

Visual identity:

- Near-black backgrounds
- Bone/white typography
- `#ff5f1f` as a restrained signal accent
- Oversized editorial typography
- Strong hierarchy and generous spacing
- Subtle technical grids and instrumentation
- Original SVG and lightweight visual systems
- Purposeful motion that communicates state or system behavior
- The Observer as a recurring but restrained brand asset

Avoid generic SaaS cards, dashboard aesthetics, excessive GitHub-like UI, decorative complexity, and trend-driven redesigns that weaken Jay's identity.

The site should feel editorial, technical, human, and commercially legible. Prioritize the best end user experience over decorative complexity.

## Information architecture

Lead with the operational problem, bounded offer and obvious next action. A busy contractor should understand the offer within the first viewport. Reuse services.html as the detailed commercial page. Keep personal writing, creative work, research and the engineering archive accessible as secondary depth.

Preserve public routes, fragments, generated-content boundaries, evidence and the frozen preservation contract in docs/systems-library-inventory.json and scripts/library-contract.cjs. The exact markup of #top, #about, #now, #curiosity, #principles and #contact is protected. Prefer an additive commercial lead outside protected elements and refinement of services.html. If intentional changes to protected content are necessary, identify the exact conflict and propose a narrowly scoped owner-reviewed migration before modifying the preservation contract. Never silently recapture the inventory, remove evidence, or weaken tests.

Historical identity-pivot, redesign and library documents are records of previous milestones. Current AGENTS.md governs positioning; old branch instructions do not authorize writes. Do not create competing service routes, a journal, CMS or framework.

## End user experience

- Optimize for the best end user experience: immediate comprehension, clear navigation, responsive design, readable typography, keyboard operation and accessible native inquiry paths.
- Apply optimistic UI only to appropriate reversible operations with reliable reconciliation. Never claim an email was sent, a booking completed or text copied before the relevant operation succeeds. Provide truthful pending, success and error states.
- Preserve no-JavaScript functionality, reduced motion and existing visual tokens. Avoid unnecessary animation, trackers or dependencies.
- For commercial frontend work, read .agents/skills/frontend-design/SKILL.md, .agents/skills/portfolio-design/SKILL.md, .agents/skills/visual-critique/SKILL.md and .agents/skills/portfolio-qa/SKILL.md. Apply experience-budget and mechanism-storytelling when relevant. Keep research proportional to the task; inspect actual browser screenshots before claiming visual quality.

## Content ownership

Treat content as two different classes.

### Authored content

These are manually written and must never be generated from repository activity:

- Hero copy
- Personal background
- Perspective
- Working principles
- Current questions
- Personal notes
- Positioning
- Calls to action

Changes to these require editorial judgment.

### Evidence-backed content

These may be generated or refreshed from reviewed sources:

- Project metadata
- Repository metadata
- Evidence links
- Revision pins
- Activity snapshots
- Research relationships
- Maturity/status records

Generated metadata must never automatically rewrite authored content, project claims, maturity, or personal positioning.

## Current data architecture

The current portfolio system includes:

- `data/projects.json` — curated project metadata, maturity, evidence, role, visibility, and selection
- `data/research.json` — curated research thesis, focus, relationships, ledger, and engineering notes
- `data/github.json` — explicit public GitHub allowlist
- `data/activity.json` — generated public repository metadata snapshot

Rendering is deterministic and performed at authoring time.

Visitors should not require runtime GitHub API requests or runtime JSON fetching for core content.

A failed metadata refresh must not break the published site or corrupt the previous valid snapshot.

Private repository content must never be exposed through the public static site.

## Engineering constraints

- Preserve the existing static HTML/CSS/JavaScript architecture unless a clear requirement justifies changing it.
- Do not add React, Next.js, Three.js, GSAP, or other large dependencies by default.
- Prefer semantic HTML, CSS, SVG, and small JavaScript modules.
- Preserve keyboard accessibility.
- Preserve reduced-motion behavior.
- Keep essential content usable without JavaScript.
- Avoid unnecessary network requests and third-party trackers.
- Preserve portable local preview behavior.
- Do not invent project capabilities, metrics, screenshots, verification claims, or research results.
- Use repository evidence and pinned revisions for technical claims.
- Do not modify deployment configuration without a documented reason.
- Do not push, merge, or deploy without explicit authorization.

## Evidence discipline

Technical claims must remain bounded by available evidence.

Distinguish clearly between:

- implemented
- experimentally verified
- historically verified
- unverified
- research hypothesis
- editorial synthesis

Do not treat:

- repository activity as progress
- passing tests as scientific validation
- deterministic behavior as correctness
- mocked behavior as live behavior
- paper behavior as live-capital behavior
- source inspection as experimental reproduction

Project relationships must not imply integration unless an actual integration exists.

## Brand rules

The Observer is Jay's strongest existing visual brand asset.

Use it selectively:

- hero identity
- favicon / lens mark
- field-note accents
- small evidence markers where appropriate

Do not let the mascot become the subject of the website.

The favicon should derive from a simplified Observer eye/lens motif and remain recognizable at small sizes.

## Current-work philosophy

The "Now" area should communicate what Jay is thinking about, not what GitHub has recently changed.

Prefer:

- active questions
- current engineering interests
- short observations
- things being tested or reconsidered

Avoid:

- raw commit feeds
- streaks
- generic changelogs
- inflated "currently building" lists

Keep this layer lightweight until repeated usage justifies more publishing infrastructure.

## Workflow

Before substantial changes:

1. Inspect `AGENTS.md`.
2. Inspect git status.
3. Confirm the current branch and baseline.
4. Read the affected HTML, CSS, scripts, data files, and relevant documentation.
5. Identify which content is authored versus evidence-backed.
6. Create a scoped implementation plan; inspect previous commercial work before duplicating it. Use the current user-authorized branch.

During implementation:

- Make minimal, reviewable changes.
- Preserve existing work.
- Avoid unrelated cleanup.
- Keep visual and content hierarchy intentional.
- Add or update tests proportionally to the change.
- Do not weaken existing assertions merely to make CI pass.

After implementation:

- Review the full diff.
- Check for unsupported claims.
- Check for accidental private information exposure.
- Check for unrelated changes.
- Report what changed, what was tested, and what remains unverified.

## Validation

For meaningful website changes, run the relevant existing checks, including as applicable:

```sh
npm run check
npm run qa
npm run qa:aetherforge
npm run qa:live-system
git diff --check
```

Inspect responsive behavior at minimum across:

- 320px
- 390px
- tablet
- desktop

Also verify:

- keyboard navigation
- focus visibility
- reduced motion
- no-JavaScript behavior
- enlarged text
- project anchors
- internal links
- evidence links
- case-study routes
- generated-section freshness
- favicon references when applicable
- homepage/services inquiry paths, truthful interaction feedback and native email fallback
- customer comprehension and actual mobile/desktop screenshots

Browser automation supports review but does not replace manual visual inspection.

## Decision rule

Prefer clear credible customer outcomes and the best end user experience over repository detail, generated metadata, instrumentation or decorative novelty. Preserve personal voice and evidence as meaningful secondary depth. Do not sacrifice accessibility or evidence integrity.

Autobiographical claims, new commercial promises and revisions to protected authored material require Jay's review. Do not commit, push, merge, deploy, publish, spend money or delete existing work without explicit authorization for that action. A push to main may trigger automatic hosting deployment.

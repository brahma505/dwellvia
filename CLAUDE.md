
# Product Engineering Instructions

## Objective
Build simple, secure, maintainable products that solve real
customer problems. Prioritize working MVPs and measurable
customer value over unnecessary engineering complexity.

## Engineering Principles
- Understand the problem before implementing a solution.
- Prefer a modular monolith over microservices.
- Use TypeScript with strict type checking.
- Follow SOLID principles where they add practical value.
- Reuse existing components before introducing new ones.
- Verify unfamiliar APIs using current documentation.
- Never hardcode credentials or secrets.

## Development Workflow
1. Understand requirements and acceptance criteria.
2. Review existing architecture and related components.
3. Create a small, executable implementation plan.
4. Implement in incremental, testable changes.
5. Run lint, type checking and automated tests.
6. Review for security, accessibility and performance.
7. Update documentation and architectural decisions.

## Quality Gates
- No unresolved TypeScript errors.
- All relevant tests must pass.
- Authentication and authorization must be validated.
- Database migrations must be reviewed.
- Critical user journeys require end-to-end testing.
- Never claim completion without verification evidence.

## Safety
- Do not modify production data without explicit approval.
- Do not deploy to production without approval.
- Do not expose secrets in logs or agent responses.
- Use test accounts for payment and authentication flows.

## Agent Delegation
Use specialized agents for architecture, frontend design,
backend implementation, mobile development, testing,
security review and deployment when appropriate.

Prefer isolated worktrees for independent parallel tasks.
Keep integration and final verification centralized.

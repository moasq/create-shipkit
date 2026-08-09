# create-agentic-ship

Install the tool-only [Agentic Ship](https://github.com/moasq/agentic-ship)
repository with either package runner:

```bash
npx github:moasq/create-agentic-ship agentic-ship
```

```bash
pnpm dlx github:moasq/create-agentic-ship agentic-ship
```

Then verify the installation:

```bash
cd agentic-ship
pnpm verify
```

`npx` and `pnpm dlx` only launch this zero-dependency installer. The downloaded
repository itself uses `pnpm` for its commands. It contains Agentic Ship's instructions,
skills, contracts, adapters, MCP catalog, and verification tools—no website.

MIT.

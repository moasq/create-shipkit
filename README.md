# create-shipkit

```bash
npx github:moasq/create-shipkit my-app
```

Creates a folder, downloads [ShipKit](https://github.com/moasq/shipkit) into it, and
installs everything.

Zero dependencies on purpose — `npx` installs this package before it runs, so anything
in here is time you spend watching a terminal. It downloads a tarball and unpacks it
with Node's own zlib. No `git`, no `curl`, no `tar`, no shell: works the same on macOS,
Linux and Windows.

MIT.

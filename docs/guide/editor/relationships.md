# How relationships are detected

Atlas infers the lines between specs from what the specs themselves say. Each kind of signal has
a confidence tier, so you can tell a fact from a guess, and each can be switched off.

Atlas reads each feature folder's `spec.md`. A folder with no `spec.md` is read through its single
`*.spec.md` file instead (companion tools create `<name>.spec.md`). With several `*.spec.md` files
and no `spec.md`, it uses none and warns (`ambiguous-spec-file`).

## The relationship kinds

| Kind          | Tier       | Detected when                                                                    | Map default | CLI and MCP default |
| ------------- | ---------- | -------------------------------------------------------------------------------- | ----------- | ------------------- |
| Link          | definitive | a spec's files contain a relative link into another feature's folder             | on, always  | on, always          |
| Slug mention  | strong     | a spec's text names another feature's full folder name (for example `001-foo`)   | on          | on                  |
| Shared entity | medium     | two specs reference the same data-model entity that is pinned to a code location | on          | on                  |
| Bare number   | risky      | a spec mentions another feature's bare number without its folder name            | on          | **off** (opt-in)    |
| Spec → code   | layer      | a spec names a source file                                                       | on          | on                  |

Notes on the table:

- **Link** is a fact: nothing can switch it off.
- **Slug mention** is weighted by how many times the name appears, so a line gets thicker the
  more a spec talks about another.
- **Shared entity** is medium confidence. It is not a strong signal, and the map draws it dashed
  and without an arrowhead because it is symmetric: neither spec refers to the other.
- **Bare number** is the risky tier. Matches can be coincidental: performance figures, a
  reference like `Constitution IV`, link text such as `[001]` and dates can all look like feature
  numbers. The map shows it by default and lets you toggle it off. The command line and the MCP
  server leave it off, because spurious links hurt more in an agent's answer or a CI gate than on
  a map you can read. Turn it on with `--bare-numbers` on the [command line](../agents/cli.md) or
  `options.bareNumbers: true` in an [MCP tool call](../agents/mcp.md).
- **Spec → code** is a second layer, not a relationship between two specs. It is what feeds the
  **Files** list on the [map](./map.md) and the file-to-spec lookup. Turn it off with
  `--no-spec-to-code` on the [command line](../agents/cli.md) or `options.specToCode: false` in an
  [MCP tool call](../agents/mcp.md); the file-to-spec lookup then finds nothing.

How lines look on the map: solid for definitive and strong, dashed for medium, dotted for risky.

## How a signal becomes a line

- **Project scope.** A signal only ever connects two specs in the same project.
- **Direction.** A line points from the spec that refers to the spec it refers to. A shared
  entity has no direction.
- **One line per pair.** When several signals connect the same two specs, you get one line at the
  strongest tier, with all the evidence kept.
- **Self-references.** A spec that mentions itself gets no line.
- **Weight.** Slug mentions and bare numbers are weighted by how many times they appear. Every other kind has weight 1.

## What each signal looks for

- **Links** are relative markdown links that point into another feature's folder, in any of the
  spec's files.
- **Slug mentions** are whole-word matches of another feature's exact folder name. A longer name
  is not matched inside a name that contains it: `fleet-safety` is not found inside
  `fleet-safety-audit`. Only real sibling folders can match, so an arbitrary word never forms a
  line.
- **Shared entities** come from the headings in a feature's `data-model.md` that name a code type
  or location, in the form `### Name (… path-or-type:optional-line …)`. The code pin is required.
  Matching on the name alone is too noisy (`Type`, `Derived`, `Reused`), so an entity with no pin
  does not take part.
- **Bare numbers** are three-digit tokens that match an existing feature's number. A token that
  is part of a slug, a task id such as `T012`, or a code or line reference such as `:042` does not
  count. If two folders in a project share the same number, no line is drawn and the result
  carries an `ambiguous-number` warning.
- **Spec → code** is the set of source-file paths a spec names, either as a relative link or in
  backticks, plus the code location an entity is pinned to.

## Any numbering scheme

A spec's identity is its **folder name**, and every reference is resolved against the real
folders next to it. Links and slug mentions therefore work the same for sequential
(`003-graph-rendering`), timestamp (`20260719-143022-graph-rendering`), unnumbered and mixed
repositories. If your team switched Spec Kit to timestamp numbering to avoid number collisions,
the graph keeps its connections.

Bare numbers are the exception: they stay three digits and apply only to folders that have a
numeric prefix. A timestamp or unnumbered folder never gets a bare-number line, and never causes
an error.

## Resilience

A malformed or unreadable spec does not stop the rest. It yields a warning next to a partial
result, and the map marks the spec with a highlighted border.

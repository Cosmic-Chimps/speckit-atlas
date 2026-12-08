### Security

- **Updated the MCP server's bundled dependencies**: `speckit-atlas-mcp` (and the MCP server the
  extension offers to your editor) bundles `@modelcontextprotocol/sdk`, `zod` and `fast-uri`. They
  are now on versions that include published security fixes. Other packages that were updated
  alongside them (build and test tooling, and the SDK's HTTP-server dependencies) are not part of
  the shipped CLI or MCP bundles.

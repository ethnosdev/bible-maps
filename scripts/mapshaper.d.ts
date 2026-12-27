declare module "mapshaper" {
  const mapshaper: {
    applyCommands(
      commands: string,
      input?: Record<string, string | Uint8Array | object>,
    ): Promise<Record<string, string | Uint8Array>>;
  };
  export default mapshaper;
}

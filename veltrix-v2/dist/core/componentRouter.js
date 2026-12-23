const routes = [];
export function registerRoute(prefix, handler) {
    if (routes.some((r) => r.prefix === prefix))
        return;
    routes.push({ prefix, handler });
}
export function findRoute(interaction) {
    if (!interaction.isMessageComponent() && !interaction.isModalSubmit())
        return null;
    const id = interaction.customId;
    return routes.find((r) => id.startsWith(r.prefix))?.handler ?? null;
}

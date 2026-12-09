export const SIDEBAR_COOKIE = "fyve-sidebar";

/**
 * Clases para la barra lateral contraída (solo escritorio / iPad horizontal, `lg`).
 * El contenedor lleva `group/shell` y `data-collapsed`; en el cajón móvil nunca aplican.
 */
export const RAIL = {
  hide: "lg:group-data-[collapsed]/shell:hidden",
  center: "lg:group-data-[collapsed]/shell:justify-center lg:group-data-[collapsed]/shell:px-0",
} as const;

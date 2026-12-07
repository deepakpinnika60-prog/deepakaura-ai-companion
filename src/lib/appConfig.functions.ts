import { createServerFn } from "@tanstack/react-start";
import { publicConfig } from "./appSettings";
import { getAppSettings } from "./appSettings.server";

/** Daily limits and the maintenance notice, for every visitor. */
export const getPublicAppConfig = createServerFn({ method: "GET" }).handler(async () => publicConfig(await getAppSettings()));

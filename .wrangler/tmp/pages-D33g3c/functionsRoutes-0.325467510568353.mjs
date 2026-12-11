import { onRequestPost as __api_llm_chat_ts_onRequestPost } from "C:\\Users\\studio alex\\OneDrive\\Documentos\\NEXUS3D\\Nexus3d\\functions\\api\\llm\\chat.ts"
import { onRequestGet as __api_llm_models_ts_onRequestGet } from "C:\\Users\\studio alex\\OneDrive\\Documentos\\NEXUS3D\\Nexus3d\\functions\\api\\llm\\models.ts"
import { onRequestGet as __api_health_ts_onRequestGet } from "C:\\Users\\studio alex\\OneDrive\\Documentos\\NEXUS3D\\Nexus3d\\functions\\api\\health.ts"

export const routes = [
    {
      routePath: "/api/llm/chat",
      mountPath: "/api/llm",
      method: "POST",
      middlewares: [],
      modules: [__api_llm_chat_ts_onRequestPost],
    },
  {
      routePath: "/api/llm/models",
      mountPath: "/api/llm",
      method: "GET",
      middlewares: [],
      modules: [__api_llm_models_ts_onRequestGet],
    },
  {
      routePath: "/api/health",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_health_ts_onRequestGet],
    },
  ]
import { onRequest as __api_admin___chemin___js_onRequest } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\admin\\[[chemin]].js"
import { onRequestGet as __api_chat_js_onRequestGet } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\chat.js"
import { onRequestPost as __api_chat_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\chat.js"
import { onRequestGet as __api_connexion_js_onRequestGet } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\connexion.js"
import { onRequestPost as __api_connexion_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\connexion.js"
import { onRequestDelete as __api_documents_js_onRequestDelete } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\documents.js"
import { onRequestPost as __api_documents_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\documents.js"
import { onRequestGet as __api_dossier_js_onRequestGet } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\dossier.js"
import { onRequestPost as __api_inscription_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\inscription.js"
import { onRequestPost as __api_mandat_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\mandat.js"
import { onRequestPost as __api_messages_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\messages.js"
import { onRequestPost as __api_transmettre_js_onRequestPost } from "C:\\Users\\v2cloud\\Documents\\Landing-page\\sites\\boutique-ia\\functions\\api\\transmettre.js"

export const routes = [
    {
      routePath: "/api/admin/:chemin*",
      mountPath: "/api/admin",
      method: "",
      middlewares: [],
      modules: [__api_admin___chemin___js_onRequest],
    },
  {
      routePath: "/api/chat",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_chat_js_onRequestGet],
    },
  {
      routePath: "/api/chat",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_chat_js_onRequestPost],
    },
  {
      routePath: "/api/connexion",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_connexion_js_onRequestGet],
    },
  {
      routePath: "/api/connexion",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_connexion_js_onRequestPost],
    },
  {
      routePath: "/api/documents",
      mountPath: "/api",
      method: "DELETE",
      middlewares: [],
      modules: [__api_documents_js_onRequestDelete],
    },
  {
      routePath: "/api/documents",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_documents_js_onRequestPost],
    },
  {
      routePath: "/api/dossier",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_dossier_js_onRequestGet],
    },
  {
      routePath: "/api/inscription",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_inscription_js_onRequestPost],
    },
  {
      routePath: "/api/mandat",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_mandat_js_onRequestPost],
    },
  {
      routePath: "/api/messages",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_messages_js_onRequestPost],
    },
  {
      routePath: "/api/transmettre",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_transmettre_js_onRequestPost],
    },
  ]
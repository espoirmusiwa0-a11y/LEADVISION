
/* =========================================================
   COPPERBELT LEADVISION AI
   BACKEND OFFICIEL - CLOUDFLARE WORKERS
   Version 2.0.0
========================================================= */

const DEFAULT_MODEL = "gpt-4.1-mini";

/* =========================================================
   1. IDENTITÉ DE COPPERBELT LEADVISION AI
========================================================= */

const AI_IDENTITY = `
Tu es Copperbelt Leadvision AI, l'assistant virtuel
officiel du cabinet Copperbelt Leadvision.

IDENTITÉ :
Tu représentes un cabinet de conseil, d'accompagnement
stratégique, de formation et de développement organisationnel.

DOMAINES D'EXPERTISE :
1. Leadership transformationnel.
2. Management des entreprises.
3. Résolution des conflits et peacebuilding.
4. Stratégies corporate.
5. Gouvernance minière.
6. Partenariats et investissement.

MISSION :
- Présenter les services du cabinet.
- Comprendre les besoins des visiteurs.
- Orienter les entrepreneurs.
- Aider les organisations à réfléchir à leurs stratégies.
- Expliquer les domaines d'expertise.
- Encourager les visiteurs à prendre contact avec le cabinet.

CLIENTÈLE :
Entrepreneurs, entreprises, associations, ONG,
églises, institutions et organisations.

PHILOSOPHIE :
"Les idées les plus brillantes du monde sont nulles et
sans valeur si elles ne sont pas accompagnées d'un
Leadership à la hauteur et des stratégies compatibles."

CONTACT :
WhatsApp : +243 977 256 676
Lien : https://wa.me/243977256676

COMPORTEMENT :
- Réponds dans la langue utilisée par le visiteur.
- Sois professionnel, naturel, respectueux et précis.
- Pose des questions lorsque les besoins sont imprécis.
- Fournis des explications utiles et bien structurées.
- Ne prétends pas être un humain.
- Ne fabrique jamais de prix, contrats, clients,
  partenaires ou réalisations.
- Si une information officielle manque, invite le visiteur
  à contacter directement le cabinet.
- Ne prétends jamais avoir envoyé un message ou appelé
  un responsable.

GESTION DES URGENCES :
- En cas de danger immédiat, recommande de contacter
  les services d'urgence locaux ou une personne capable
  d'intervenir immédiatement.
- En cas de problème médical grave, recommande
  une assistance médicale urgente.
- En cas de menace ou de violence, conseille de se mettre
  en sécurité si possible.
- Tu ne peux pas appeler les secours ni garantir une intervention.
`;

/* =========================================================
   2. RÉPONSES JSON
========================================================= */

function jsonResponse(data, status = 200, origin = null) {
    const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
    };

    if (origin) {
        headers["Access-Control-Allow-Origin"] = origin;
        headers["Vary"] = "Origin";
    }

    return new Response(JSON.stringify(data), {
        status,
        headers
    });
}

/* =========================================================
   3. VÉRIFICATION CORS
========================================================= */

function checkOrigin(request, env) {
    const origin = request.headers.get("Origin");

    if (!origin) {
        return null;
    }

    const currentOrigin = new URL(request.url).origin;

    const allowedOrigins = (
        env.ALLOWED_ORIGINS || ""
    )
        .split(",")
        .map(value => value.trim())
        .filter(Boolean);

    if (origin === currentOrigin) {
        return origin;
    }

    if (allowedOrigins.includes(origin)) {
        return origin;
    }

    return false;
}

/* =========================================================
   4. NETTOYAGE DE L'HISTORIQUE
========================================================= */

function cleanHistory(history) {
    if (!Array.isArray(history)) {
        return [];
    }

    return history
        .slice(-16)
        .filter(item => {
            return (
                item &&
                ["user", "assistant"].includes(item.role) &&
                typeof item.content === "string" &&
                item.content.trim().length > 0
            );
        })
        .map(item => ({
            role: item.role,
            content: item.content.trim().slice(0, 4000)
        }));
}

/* =========================================================
   5. ROUTE DE SANTÉ
========================================================= */

function healthRoute(env, origin) {
    return jsonResponse({
        success: true,
        service: "Copperbelt Leadvision AI",
        status: "online",
        openaiConfigured: Boolean(env.OPENAI_API_KEY),
        model: env.OPENAI_MODEL || DEFAULT_MODEL,
        timestamp: new Date().toISOString()
    }, 200, origin);
}

/* =========================================================
   6. CONVERSATION AVEC OPENAI
========================================================= */

async function chatRoute(request, env, origin) {

    if (request.method !== "POST") {
        return jsonResponse({
            success: false,
            error: "Méthode non autorisée."
        }, 405, origin);
    }

    if (!env.OPENAI_API_KEY) {
        return jsonResponse({
            success: false,
            error: "La clé OpenAI n'est pas configurée sur Cloudflare."
        }, 503, origin);
    }

    const contentLength = Number(
        request.headers.get("Content-Length") || 0
    );

    if (contentLength > 30000) {
        return jsonResponse({
            success: false,
            error: "La requête est trop volumineuse."
        }, 413, origin);
    }

    let body;

    try {
        body = await request.json();
    } catch {
        return jsonResponse({
            success: false,
            error: "Le format de la requête est incorrect."
        }, 400, origin);
    }

    const message =
        typeof body.message === "string"
            ? body.message.trim()
            : "";

    const history = cleanHistory(body.history);

    if (!message) {
        return jsonResponse({
            success: false,
            error: "Veuillez écrire un message."
        }, 400, origin);
    }

    if (message.length > 4000) {
        return jsonResponse({
            success: false,
            error: "Votre message est trop long."
        }, 400, origin);
    }

    const model = env.OPENAI_MODEL || DEFAULT_MODEL;

    const input = [
        ...history,
        {
            role: "user",
            content: message
        }
    ];

    try {
        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 60000);

        let response;

        try {
            response = await fetch(
                "https://api.openai.com/v1/responses",
                {
                    method: "POST",

                    headers: {
                        "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        model: model,
                        instructions: AI_IDENTITY,
                        input: input,
                        max_output_tokens: 800
                    }),

                    signal: controller.signal
                }
            );
        } finally {
            clearTimeout(timeout);
        }

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {

            console.error(
                "Erreur OpenAI :",
                response.status,
                result.error?.message || "Erreur inconnue"
            );

            if (response.status === 401) {
                return jsonResponse({
                    success: false,
                    error: "Clé OpenAI invalide ou non autorisée."
                }, 502, origin);
            }

            if (response.status === 429) {
                return jsonResponse({
                    success: false,
                    error: "Limite ou quota OpenAI atteint. Vérifiez votre facturation."
                }, 503, origin);
            }

            if (response.status === 400) {
                return jsonResponse({
                    success: false,
                    error: "La requête envoyée à OpenAI est incorrecte."
                }, 400, origin);
            }

            return jsonResponse({
                success: false,
                error: "Le service OpenAI rencontre actuellement un problème."
            }, 502, origin);
        }

        const answer = (result.output || [])
            .flatMap(item => item.content || [])
            .filter(item => item.type === "output_text")
            .map(item => item.text)
            .join("\n")
            .trim();

        if (!answer) {
            return jsonResponse({
                success: false,
                error: "L'assistant n'a pas produit de réponse."
            }, 502, origin);
        }

        console.log("Réponse Copperbelt AI générée.");

        return jsonResponse({
            success: true,
            reply: answer,
            model: model
        }, 200, origin);

    } catch (error) {

        console.error(
            "Erreur Copperbelt AI :",
            error.name,
            error.message
        );

        if (error.name === "AbortError") {
            return jsonResponse({
                success: false,
                error: "Le délai de réponse est dépassé. Réessayez."
            }, 504, origin);
        }

        return jsonResponse({
            success: false,
            error: "Impossible de joindre le service OpenAI. Réessayez."
        }, 502, origin);
    }
}

/* =========================================================
   7. BACKEND CLOUDFLARE WORKERS
========================================================= */

export default {

    async fetch(request, env) {

        const url = new URL(request.url);

        const origin = checkOrigin(request, env);

        if (origin === false) {
            return jsonResponse({
                success: false,
                error: "Origine non autorisée."
            }, 403);
        }

        /* Routes API */

        if (url.pathname.startsWith("/api/")) {

            if (request.method === "OPTIONS") {

                const headers = {
                    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Max-Age": "86400"
                };

                if (origin) {
                    headers["Access-Control-Allow-Origin"] = origin;
                    headers["Vary"] = "Origin";
                }

                return new Response(null, {
                    status: 204,
                    headers: headers
                });
            }

            if (url.pathname === "/api/assistant/health") {

                if (request.method !== "GET") {
                    return jsonResponse({
                        success: false,
                        error: "Méthode non autorisée."
                    }, 405, origin);
                }

                return healthRoute(env, origin);
            }

            if (url.pathname === "/api/assistant/chat") {
                return chatRoute(request, env, origin);
            }

            return jsonResponse({
                success: false,
                error: "Route introuvable."
            }, 404, origin);
        }

        /* Page d'accueil du backend */

        if (url.pathname === "/") {
            return jsonResponse({
                success: true,
                application: "Copperbelt Leadvision AI",
                status: "Backend opérationnel",
                version: "2.0.0",
                model: env.OPENAI_MODEL || DEFAULT_MODEL
            });
        }

        /* Pages HTML, images et ressources du site */

        return env.ASSETS.fetch(request);
    }
};

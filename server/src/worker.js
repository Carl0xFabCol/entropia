// Cloudflare Worker de Entropía. La lógica está en core.js; aquí solo se conecta D1.
import { handleRequest } from './core.js';
import { d1Store } from './d1.js';

export default {
  fetch: (req, env) => handleRequest(req, env, d1Store(env.DB)),
};

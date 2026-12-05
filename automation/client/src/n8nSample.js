/**
 * A ready-to-import n8n workflow:
 *   Webhook (receives every Autopilot event)
 *   → Code (turns big orders into a Telegram alert)
 *   → HTTP Request (sends it back through Autopilot's /api/v1/messages)
 *
 * Import in n8n: Workflows → Import from file. Then replace YOUR_API_KEY.
 */
export const n8nSampleWorkflow = (ep) => ({
  name: 'InkDapper Autopilot — big order alert (sample)',
  nodes: [
    {
      parameters: { httpMethod: 'POST', path: 'inkdapper-autopilot', responseMode: 'onReceived', options: {} },
      id: 'a1b2c3d4-0001-4000-8000-000000000001',
      name: 'Autopilot event',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2,
      position: [0, 0],
      webhookId: 'inkdapper-autopilot',
    },
    {
      parameters: {
        jsCode:
          "// Only continue for orders above ₹1500\nconst out = [];\nfor (const item of $input.all()) {\n  const e = item.json.body || item.json;\n  if (e.type === 'order.placed' && Number(e.payload?.amount) >= 1500) {\n    out.push({ json: {\n      channel: 'telegram',\n      category: 'internal',\n      workflow: 'big-order-alert',\n      dedupeKey: 'big-order-' + e.payload.orderId,\n      telegram: { text: '🔥 Big order: ₹' + e.payload.amount + ' (' + e.payload.paymentMethod + ')' }\n    }});\n  }\n}\nreturn out;",
      },
      id: 'a1b2c3d4-0002-4000-8000-000000000002',
      name: 'Big orders only',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [260, 0],
    },
    {
      parameters: {
        method: 'POST',
        url: `${ep.v1}/messages`,
        sendHeaders: true,
        headerParameters: { parameters: [{ name: 'x-api-key', value: 'YOUR_API_KEY' }] },
        sendBody: true,
        specifyBody: 'json',
        jsonBody: '={{ JSON.stringify($json) }}',
        options: {},
      },
      id: 'a1b2c3d4-0003-4000-8000-000000000003',
      name: 'Send via Autopilot',
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [520, 0],
    },
  ],
  connections: {
    'Autopilot event': { main: [[{ node: 'Big orders only', type: 'main', index: 0 }]] },
    'Big orders only': { main: [[{ node: 'Send via Autopilot', type: 'main', index: 0 }]] },
  },
  settings: { executionOrder: 'v1' },
});

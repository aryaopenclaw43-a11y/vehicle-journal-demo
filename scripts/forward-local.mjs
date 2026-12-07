import { connect, createServer } from "node:net";

// Forward only to the isolated app. This preserves the browser's Host header
// and streaming responses while Docker publishes the relay on host loopback.
createServer((client) => {
  const app = connect({ host: "demo-web", port: 3000 });
  client.on("error", () => app.destroy());
  app.on("error", () => client.destroy());
  client.on("close", () => app.destroy());
  app.on("close", () => {
    if (!app.readableEnded) client.destroy();
  });
  client.pipe(app).pipe(client);
}).listen(8080, "0.0.0.0");

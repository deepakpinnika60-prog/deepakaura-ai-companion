import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/download")({
  head: () => ({ meta: [
    { title: "Shadow by Neuron — Download for Windows" },
    { name: "description", content: "Download the desktop app with Shadow directly from its main page." },
    { property: "og:title", content: "Shadow by Neuron" },
    { property: "og:description", content: "A voice and screen companion for your Windows apps." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/skycloud", statusCode: 301 }); },
});

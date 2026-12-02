"use client";

import dynamic from "next/dynamic";

const Editor = dynamic(() => import("@/components/editor-app"), {
  ssr: false,
  loading: () => (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="font-heading text-2xl">套版台</p>
        <p className="mt-2 text-sm text-muted-foreground">正在准备本地套版，图片不会离开这台浏览器。</p>
      </div>
    </main>
  ),
});

export default function Page() {
  return <Editor />;
}

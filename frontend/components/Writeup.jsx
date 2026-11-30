"use client";

import { useEffect, useRef, useState } from "react";
import Image from "@tiptap/extension-image";
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { api } from "../lib/api";

function ProjectImage({ node, editor, updateAttributes }) {
  const { projectId, getToken } = editor.options.editorProps.projectImages;
  const source = node.attrs.src;
  const [preview, setPreview] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!source?.startsWith("project-image:")) return;
    const controller = new AbortController();
    const imageId = source.slice("project-image:".length);
    let url;
    api(`/projects/${projectId}/images/${encodeURIComponent(imageId)}`, {
      token: getToken(), signal: controller.signal, blob: true,
    }).then((image) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(image);
      setPreview({ source, url });
    }).catch((error) => {
      if (error.name !== "AbortError") setFailed(true);
    });

    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, projectId, getToken]);

  return (
    <NodeViewWrapper as="figure" className="writeup-image">
      {preview?.source === source
        ? <img src={preview.url} alt={node.attrs.alt || ""} />
        : <p role="status">{failed ? "Image unavailable." : "Loading image…"}</p>}
      {editor.isEditable && (
        <label contentEditable={false}>Image description
          <input value={node.attrs.alt || ""} maxLength={200} onChange={(event) => updateAttributes({ alt: event.target.value })} />
        </label>
      )}
    </NodeViewWrapper>
  );
}

const ProjectImageExtension = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ProjectImage);
  },
});

function Toolbar({ editor, projectId, token, onUploading }) {
  const input = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  function link() {
    const previous = editor.getAttributes("link").href || "";
    const href = window.prompt("Link URL. Leave blank to remove the link.", previous);
    if (href === null) return;
    if (!href.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    try {
      const url = new URL(href);
      if (!["https:", "http:"].includes(url.protocol)) throw new Error();
      const chain = editor.chain().focus().extendMarkRange("link");
      if (editor.state.selection.empty && !previous) {
        chain.insertContent({ type: "text", text: url.href, marks: [{ type: "link", attrs: { href: url.href } }] }).run();
      } else {
        chain.setLink({ href: url.href }).run();
      }
      setError("");
    } catch {
      setError("Enter a full link beginning with https:// or http://.");
    }
  }

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const body = new FormData();
    body.set("file", file);
    setUploading(true);
    onUploading(true);
    setError("");
    try {
      const { src } = await api(`/projects/${projectId}/images`, { token, method: "POST", body });
      editor.chain().focus().setImage({ src, alt: "" }).run();
    } catch (err) {
      setError(err.message);
    } finally {
      onUploading(false);
      setUploading(false);
    }
  }

  return (
    <div className="editor-tools">
      <div className="toolbar" role="group" aria-label="Writeup formatting">
        <button type="button" onClick={() => editor.chain().focus().setParagraph().run()}>Text</button>
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>Heading</button>
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>Subheading</button>
        <button type="button" onClick={() => editor.chain().focus().toggleBold().run()}><strong>Bold</strong></button>
        <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()}><em>Italic</em></button>
        <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()}>Bullets</button>
        <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()}>Numbered list</button>
        <button type="button" onClick={() => editor.chain().focus().toggleCodeBlock().run()}>Code block</button>
        <button type="button" onClick={link}>Link</button>
        <button type="button" onClick={() => input.current.click()} disabled={uploading}>{uploading ? "Uploading…" : "Insert image"}</button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={upload} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

export default function Writeup({ projectId, token, content, editable = false, onChange, onUploading }) {
  const tokenRef = useRef(token);
  useEffect(() => { tokenRef.current = token; }, [token]);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: !editable } }),
      ProjectImageExtension,
    ],
    content,
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: editable ? { "aria-label": "Project writeup", role: "textbox", "aria-multiline": "true" } : {},
      projectImages: { projectId, getToken: () => tokenRef.current },
    },
    onUpdate: ({ editor: instance }) => onChange?.(instance.getJSON()),
  });

  if (!editor) return <p role="status">Loading writeup…</p>;
  return (
    <div className={editable ? "writeup editor" : "writeup"}>
      {editable && <Toolbar editor={editor} projectId={projectId} token={token} onUploading={onUploading} />}
      <EditorContent editor={editor} />
    </div>
  );
}

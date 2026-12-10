"use client";

import { useEffect, useRef, useState } from "react";
import {
  Alignment,
  BlockQuote,
  Bold,
  ClassicEditor,
  Essentials,
  GeneralHtmlSupport,
  Heading,
  HorizontalLine,
  Image,
  ImageInsertViaUrl,
  Italic,
  Link,
  List,
  Paragraph,
  RemoveFormat,
  SourceEditing,
  Strikethrough,
  Table,
  TableToolbar,
  Underline,
  Undo,
} from "ckeditor5";
import "ckeditor5/ckeditor5.css";

interface BlogCkEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
}

export function BlogCkEditor({ value, onChange }: BlogCkEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<ClassicEditor | null>(null);
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const [loadError, setLoadError] = useState("");

  latestValueRef.current = value;
  onChangeRef.current = onChange;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let cancelled = false;
    let createdEditor: ClassicEditor | null = null;

    ClassicEditor.create(el, {
      licenseKey: "GPL",
      plugins: [
        Essentials,
        Paragraph,
        Heading,
        Bold,
        Italic,
        Underline,
        Strikethrough,
        Link,
        List,
        BlockQuote,
        Table,
        TableToolbar,
        Alignment,
        HorizontalLine,
        Image,
        ImageInsertViaUrl,
        GeneralHtmlSupport,
        SourceEditing,
        RemoveFormat,
        Undo,
      ],
      toolbar: {
        items: [
          "undo",
          "redo",
          "|",
          "heading",
          "|",
          "bold",
          "italic",
          "underline",
          "strikethrough",
          "removeFormat",
          "|",
          "link",
          "insertImage",
          "insertTable",
          "blockQuote",
          "horizontalLine",
          "|",
          "bulletedList",
          "numberedList",
          "alignment",
          "|",
          "sourceEditing",
        ],
        shouldNotGroupWhenFull: true,
      },
      heading: {
        options: [
          { model: "paragraph", title: "Paragraph", class: "ck-heading_paragraph" },
          {
            model: "heading2",
            view: "h2",
            title: "Heading 2",
            class: "ck-heading_heading2",
          },
          {
            model: "heading3",
            view: "h3",
            title: "Heading 3",
            class: "ck-heading_heading3",
          },
          {
            model: "heading4",
            view: "h4",
            title: "Heading 4",
            class: "ck-heading_heading4",
          },
        ],
      },
      table: {
        contentToolbar: ["tableColumn", "tableRow", "mergeTableCells"],
      },
      htmlSupport: {
        allow: [
          {
            name: /.*/,
            attributes: true,
            classes: true,
            styles: true,
          },
        ],
      },
      initialData: latestValueRef.current || "",
    })
      .then((editor) => {
        if (cancelled) {
          editor.destroy().catch(() => undefined);
          return;
        }
        createdEditor = editor;
        editorRef.current = editor;
        editor.model.document.on("change:data", () => {
          const next = editor.getData();
          latestValueRef.current = next;
          onChangeRef.current(next);
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to initialize CKEditor."
          );
        }
      });

    return () => {
      cancelled = true;
      editorRef.current = null;
      if (createdEditor) {
        createdEditor.destroy().catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (value !== latestValueRef.current && editor.getData() !== value) {
      latestValueRef.current = value;
      editor.setData(value || "");
    }
  }, [value]);

  if (loadError) {
    return (
      <div className="adm-alert adm-alert-error" role="status">
        CKEditor failed to load ({loadError}). Switch to Source HTML mode above.
      </div>
    );
  }

  return (
    <div className="adm-ckeditor-wrap">
      <div ref={hostRef} />
    </div>
  );
}

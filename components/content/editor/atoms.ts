import type { Node as PMNode } from "prosemirror-model";
import type { NodeView, NodeViewConstructor } from "prosemirror-view";
import type { Block } from "@/lib/types";
import { plainInlineText } from "@/lib/inline-format";
import { imageUrl } from "@/lib/field-validation";

export const atomView =
  (onEdit: (id: string) => void): NodeViewConstructor =>
  (initial) => {
    let node = initial;
    const dom = document.createElement("figure");
    dom.className = "cms-rich-atom cms-rich-atom-" + node.type.name;
    dom.contentEditable = "false";
    dom.tabIndex = 0;
    dom.setAttribute("role", "button");
    const render = () => {
      const block = node.attrs.block as Block;
      dom.replaceChildren();
      dom.dataset.blockId = node.attrs.id;
      const image = node.type.name === "image";
      dom.setAttribute(
        "aria-label",
        image ? "Edit image" : "Edit game details"
      );
      if (image && block?.url && imageUrl.safeParse(block.url).success) {
        const img = document.createElement("img");
        img.src = block.url;
        img.alt = block.alt || "";
        img.draggable = false;
        dom.append(img);
      }
      const body = document.createElement("figcaption");
      body.className = "cms-rich-atom-body";
      const title = document.createElement("strong");
      title.textContent = image
        ? (block && plainInlineText(block)) || block?.alt || "Image"
        : block?.text || "Game details";
      body.append(title);
      if (!image) {
        const details = [
          block?.publisher,
          block?.version,
          block?.android,
        ].filter(Boolean);
        if (details.length) {
          const detail = document.createElement("span");
          detail.textContent = details.join(" · ");
          body.append(detail);
        }
      }
      const hint = document.createElement("span");
      hint.className = "cms-rich-atom-hint";
      hint.textContent = image ? "Edit image" : "Edit details";
      body.append(hint);
      dom.append(body);
    };
    render();
    const click = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      onEdit(node.attrs.id);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") click(event);
    };
    dom.addEventListener("click", click);
    dom.addEventListener("keydown", key);
    return {
      dom,
      update(next: PMNode) {
        if (next.type !== node.type) return false;
        node = next;
        render();
        return true;
      },
      ignoreMutation: () => true,
      destroy() {
        dom.removeEventListener("click", click);
        dom.removeEventListener("keydown", key);
      },
    } satisfies NodeView;
  };

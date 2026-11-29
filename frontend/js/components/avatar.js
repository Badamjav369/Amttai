// What fills a round avatar: the person's photo, or the first letter of their name.
import { html } from "../core/html.js";

export const avatarContent = (user) => (user.photo ? html`<img src="${user.photo}" alt="" decoding="async">` : html`${user.name.slice(0, 1).toUpperCase()}`);

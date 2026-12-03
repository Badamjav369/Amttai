// A person's page: the Follow button (components/follow-button.js), with the follower count beside it following
// along, and the counts running up when the page opens.
import { countUp } from "../../components/profile-hero.js";
import { wireFollow } from "../../components/follow-button.js";

export function init({ data, signal }) {
  const { person } = data;
  const button = document.querySelector("[data-follow]");
  if (button) {
    const count = document.querySelector("[data-followers]");
    const others = person.followerCount - (person.following ? 1 : 0); // followers besides you
    wireFollow(button, person.id, signal, (on) => (count.textContent = others + (on ? 1 : 0)));
  }
  countUp();
}

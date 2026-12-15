<script lang="ts">
  import { AVATAR_COLORS, AVATAR_SHAPES, normalizeAvatar, type Avatar } from '$lib/avatars';

  let {
    avatar,
    size = 38,
    class: className = '',
    title = ''
  }: {
    avatar: Avatar;
    size?: number | string;
    class?: string;
    title?: string;
  } = $props();

  let safe = $derived(normalizeAvatar(avatar));
  let spec = $derived(AVATAR_SHAPES[safe.shape]);
  let fill = $derived(AVATAR_COLORS[safe.color].hex);
  let label = $derived(title || `${AVATAR_COLORS[safe.color].name} ${spec.name}`);
  let sizeAttr = $derived(typeof size === 'number' ? `${size}px` : size);
</script>

<svg
  viewBox="-4 -4 108 108"
  class={`mc-avatar ${className}`}
  style:width={sizeAttr}
  style:height={sizeAttr}
  xmlns="http://www.w3.org/2000/svg"
  role="img"
  aria-label={label}
>
  <g transform={`rotate(${spec.angle} 50 50)`}>
    <path
      d={spec.path}
      fill={fill}
      stroke="#121212"
      stroke-width="5"
      stroke-linejoin="round"
    />
    <g transform="translate(4 0) skewX(-5)">
      <ellipse cx="37" cy={spec.eyeY} rx="12.8" ry="19" fill="#ffffff" stroke="#121212" stroke-width="3.2" />
      <ellipse cx={37 + spec.pupilX} cy={spec.eyeY + spec.pupilYOffset} rx="6.7" ry="11.8" fill="#121212" />
      <ellipse cx="63" cy={spec.eyeY} rx="12.8" ry="19" fill="#ffffff" stroke="#121212" stroke-width="3.2" />
      <ellipse cx={63 + spec.pupilX} cy={spec.eyeY + spec.pupilYOffset} rx="6.7" ry="11.8" fill="#121212" />
    </g>
  </g>
</svg>

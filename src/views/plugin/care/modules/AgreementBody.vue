<template>
  <article class="agreement">
    <h2>{{ data.name }}</h2>
    <small
      >版本 {{ data.version }} · {{ data.ends.join('、') }} · {{ data.devices.join('、') }}</small
    >
    <p v-if="data.summary" class="xz-callout mt-3">{{ data.summary }}</p>
    <iframe
      v-if="data.rich"
      sandbox=""
      title="协议正文"
      style="border: 0; width: 100%; height: 350px"
      :srcdoc="safeBody"
    />
    <template v-for="(line, i) in (data.rich ? '' : data.body).split('\n')" :key="i">
      <h3 v-if="line.startsWith('## ')">{{ line.slice(3) }}</h3>
      <p v-else
        ><span v-if="line.startsWith('- ')">• </span
        ><template v-for="(part, j) in line.replace(/^- /, '').split('**')" :key="j"
          ><strong v-if="j % 2">{{ part }}</strong
          ><template v-else>{{ part }}</template></template
        ></p
      >
    </template>
  </article>
</template>
<script setup lang="ts">
  import type { Agreement } from '../api'
  const props = defineProps<{ data: Agreement }>()
  const safeBody = computed(() => {
    const root = document.createElement('template')
    root.innerHTML = props.data.body
    for (const el of Array.from(root.content.querySelectorAll('*'))) {
      if (
        ![
          'H1',
          'H2',
          'H3',
          'H4',
          'H5',
          'H6',
          'P',
          'B',
          'BR',
          'EM',
          'STRONG',
          'I',
          'U',
          'SPAN',
          'OL',
          'UL',
          'LI',
          'IMG',
          'DIV'
        ].includes(el.tagName)
      ) {
        el.replaceWith(el.textContent || '')
        continue
      }
      for (const a of Array.from(el.attributes))
        if (
          !['style', 'alt'].includes(a.name) &&
          !(a.name === 'src' && el.tagName === 'IMG' && a.value.startsWith('data:image/'))
        )
          el.removeAttribute(a.name)
    }
    return (
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>body{font:14px/1.8 system-ui;color:#384761}img{max-width:100%}</style>` +
      root.innerHTML
    )
  })
</script>
<style scoped>
  .agreement {
    overflow-wrap: anywhere;
    line-height: 1.85;
  }
  .agreement h2 {
    font-size: 19px;
    font-weight: 600;
  }
  .agreement h3 {
    margin: 16px 0 6px;
    font-size: 15px;
    font-weight: 600;
  }
  .agreement p {
    white-space: pre-wrap;
    min-height: 6px;
  }
</style>

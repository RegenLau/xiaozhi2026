<template>
  <ElDialog
    :model-value="true"
    :title="'批量导入' + ui.importType"
    align-center
    class="xz-archive"
    width="690px"
    :close-on-click-modal="false"
    @close="ui.importType = ''"
  >
    <div class="xz-body">
      <p class="xz-hint"
        >只使用虚构资料，文件在本机解析。支持 XLSX、XLS 和 CSV，首行为表头，最多 100 行。</p
      >
      <p class="xz-record">{{ headers.join('、') }}</p>
      <small v-if="devices">仅支持小智音箱。首列也可使用设备 SN，可在下方补充别名。</small>
      <div class="xz-line mt-3"
        ><input type="file" accept=".xlsx,.xls,.csv" @change="loadFile" /><ElButton
          link
          type="primary"
          @click="download"
          >下载模板</ElButton
        ></div
      >
      <ElInput
        v-model="csv"
        type="textarea"
        :rows="3"
        class="mt-3"
        :placeholder="'也可直接粘贴 CSV 内容，每行一条，不含表头'"
        @input="parseCsv"
      />
      <div class="xz-label">待导入 {{ rows.length }} {{ devices ? '台' : '位' }}</div>
      <div class="import-preview"
        ><div v-for="(r, i) in rows" :key="i" class="xz-line"
          ><span>{{ i + 1 }} {{ r.join(' · ') }}</span
          ><ElInput
            v-if="devices"
            v-model="r[2]"
            size="small"
            placeholder="设备别名"
            style="width: 158px" /></div
      ></div>
      <p class="xz-warn" v-if="problem">{{ problem }}</p>
    </div>
    <template #footer
      ><ElButton @click="ui.importType = ''">取消</ElButton
      ><ElButton
        type="primary"
        :disabled="!!problem || !rows.length || loading"
        :loading="busy"
        @click="submit"
        >确认导入</ElButton
      ></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  const { ui, save, busy } = useCare()
  const devices = ui.importType === '设备'
  const headers = devices
    ? ['设备编号', '设备类型', '别名', '在线状态', '电量', '固件版本']
    : ['姓名', '性别', '年龄', '手机号', '处方编号']
  const rows = ref<string[][]>([])
  const csv = ref(''),
    err = ref(''),
    loading = ref(false)
  const problem = computed(() => {
    if (err.value) return err.value
    if (rows.value.length > 100) return '一次最多导入 100 条'
    const seen = new Set<string>()
    for (const [i, row] of rows.value.entries()) {
      const [a, b, c, d, e] = row
      if (devices) {
        if (
          !/^[A-Za-z0-9-]{4,32}$/.test(a) ||
          !['音箱', '小智音箱'].includes(b) ||
          !c ||
          (d && !['离线', '在线'].includes(d)) ||
          (e && (!/^\d{1,3}%?$/.test(e) || parseInt(e) > 100))
        )
          return '第 ' + (i + 1) + ' 条请检查编号、类型、别名、在线状态或电量'
      } else if (
        !a ||
        !['男', '女'].includes(b) ||
        !/^\d+$/.test(c) ||
        Number(c) > 120 ||
        !/^1\d{10}$/.test(d)
      )
        return '第 ' + (i + 1) + ' 条资料不完整'
      const key = devices ? a.toUpperCase() : a + d
      if (seen.has(key)) return '第 ' + (i + 1) + ' 条与文件内已有记录重复'
      seen.add(key)
    }
    return ''
  })
  function adapt(input: string[][]) {
    const header = input[0]?.map((x) => x.replace(/\s/g, '').toUpperCase()) || []
    if (devices && ['SN', '设备SN', '设备序列号'].includes(header[0])) {
      const col = (r: string[], labels: string[]) =>
        r[header.findIndex((k) => labels.includes(k))] || ''
      return input
        .slice(1)
        .map((r) => [
          r[0],
          col(r, ['设备类型', '类型']) || '音箱',
          col(r, ['别名', '设备别名']) || '小智音箱 ' + r[0],
          col(r, ['在线', '在线状态', '状态']),
          col(r, ['电量', '剩余电量']),
          col(r, ['固件', '固件版本', '版本']),
          r[0],
          col(r, ['MAC', 'MAC地址'])
        ])
    }
    return header[0] === headers[0] ? input.slice(1) : input
  }
  function parseCsv() {
    err.value = ''
    rows.value = adapt(
      csv.value
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((s) => s.split(/[,，\t]/).map((v) => v.trim()))
    )
  }
  async function loadFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    csv.value = ''
    loading.value = true
    rows.value = []
    err.value = ''
    try {
      if (file.size > 2 * 1024 * 1024) throw Error()
      const x = await import('xlsx')
      const book = x.read(await file.arrayBuffer(), {
        type: 'array',
        sheetRows: 102,
        codepage: 65001
      })
      const input = x.utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]], {
        header: 1,
        blankrows: false,
        raw: false,
        defval: ''
      })
      if (
        input[0]?.[0] !== headers[0] &&
        !(devices && /^(设备\s*)?(SN|序列号)$/i.test(input[0]?.[0]?.trim()))
      )
        throw Error()
      rows.value = adapt(input.map((r) => r.map((s) => String(s).trim())))
    } catch {
      err.value = '无法读取文件，请使用模板并限制在 2 MB 内。'
    } finally {
      loading.value = false
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(
        [
          '\ufeff' +
            headers.join(',') +
            '\n' +
            (devices
              ? 'XZ-3001,音箱,小智音箱 01,离线,,2.3.1'
              : '示例患者,女,56,13900006999,DEMO-688')
        ],
        { type: 'text/csv' }
      )
    )
    a.download = ui.importType + '导入模板.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }
  async function submit() {
    if (problem.value || !rows.value.length) return
    const result = devices
      ? await save(
          'devices/import/save',
          {
            rows: rows.value.map(([code, , alias, online, battery, version, sn, mac]) => ({
              sn,
              mac,
              code: code.toUpperCase(),
              kind: '音箱' as const,
              alias,
              online: online === '在线',
              battery: battery ? parseInt(battery) : null,
              version
            }))
          },
          '设备已导入'
        )
      : await save(
          'patients/import/save',
          {
            rows: rows.value.map(([name, gender, age, phone, rx]) => ({
              name,
              gender,
              age: Number(age),
              phone,
              rx: rx || ''
            }))
          },
          '患者已导入'
        )
    if (result) ui.importType = ''
  }
</script>

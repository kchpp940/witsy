import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { useDocRepoEvents } from '@composables/useDocRepoEvents'
import { useDocRepoImportStore } from '@services/docrepoImportStore'
import { useWindowMock } from '@tests/mocks/window'

// Mock dialog
vi.mock('@renderer/utils/dialog', () => ({
  default: {
    alert: vi.fn(() => Promise.resolve()),
  }
}))

beforeAll(() => {
  useWindowMock()
})

afterEach(() => {
  // Reset the store state after each test
  const { resetImportState } = useDocRepoImportStore()
  resetImportState()
})

describe('useDocRepoEvents', () => {

  // Create a test component that uses the composable
  const TestComponent = defineComponent({
    setup() {
      const events = useDocRepoEvents()
      return { ...events }
    },
    template: '<div></div>'
  })

  test('initializes with default values', () => {
    const wrapper = mount(TestComponent)

    // Access the store directly to verify initial state
    const { isProcessing, queueLength, activeBases } = useDocRepoImportStore()
    expect(isProcessing.value).toBe(false)
    expect(queueLength.value).toBe(0)
    expect(activeBases.value).toEqual([])

    wrapper.unmount()
  })

  test('onMounted - registers event listeners', async () => {
    const wrapper = mount(TestComponent)

    expect(window.api._on).toHaveBeenCalledWith('docrepo-process-item-start', expect.any(Function))
    expect(window.api._on).toHaveBeenCalledWith('docrepo-process-item-done', expect.any(Function))
    expect(window.api._on).toHaveBeenCalledWith('docrepo-process-item-progress', expect.any(Function))
    expect(window.api._on).toHaveBeenCalledWith('docrepo-add-document-done', expect.any(Function))
    expect(window.api._on).toHaveBeenCalledWith('docrepo-add-document-error', expect.any(Function))
    expect(window.api._on).toHaveBeenCalledWith('docrepo-del-document-done', expect.any(Function))
    expect(window.api.docrepo.getCurrentQueueItem).toHaveBeenCalled()

    wrapper.unmount()
  })

  test('onMounted - processes current queue item if exists', async () => {
    vi.mocked(window.api.docrepo.getCurrentQueueItem).mockResolvedValueOnce({
      uuid: 'doc1',
      baseId: 'base1',
      type: 'file',
      origin: '/tmp/file1'
    } as any)

    const wrapper = mount(TestComponent)
    await nextTick()
    await nextTick()

    expect(wrapper.vm.isItemProcessing('doc1')).toBe(true)
    expect(wrapper.vm.isBaseProcessing('base1')).toBe(true)

    wrapper.unmount()
  })

  test('onMounted - processes current queue item with parentDocId', async () => {
    vi.mocked(window.api.docrepo.getCurrentQueueItem).mockResolvedValueOnce({
      uuid: 'doc1',
      baseId: 'base1',
      parentDocId: 'parent1',
      type: 'file',
      origin: '/tmp/file1'
    } as any)

    const wrapper = mount(TestComponent)
    await nextTick()
    await nextTick()

    expect(wrapper.vm.isItemProcessing('doc1')).toBe(true)
    expect(wrapper.vm.isBaseProcessing('base1')).toBe(true)

    wrapper.unmount()
  })

  test('onBeforeUnmount - unregisters event listeners', () => {
    const wrapper = mount(TestComponent)

    wrapper.unmount()

    expect(window.api._off).toHaveBeenCalledWith('docrepo-process-item-start', expect.any(String))
    expect(window.api._off).toHaveBeenCalledWith('docrepo-process-item-done', expect.any(String))
    expect(window.api._off).toHaveBeenCalledWith('docrepo-process-item-progress', expect.any(String))
    expect(window.api._off).toHaveBeenCalledWith('docrepo-add-document-done', expect.any(String))
    expect(window.api._off).toHaveBeenCalledWith('docrepo-add-document-error', expect.any(String))
    expect(window.api._off).toHaveBeenCalledWith('docrepo-del-document-done', expect.any(String))
  })

  test('isItemProcessing returns correct status', async () => {
    const { onProcessItemStart } = useDocRepoImportStore()
    
    onProcessItemStart({
      uuid: 'doc1',
      baseId: 'base1',
      type: 'file',
      origin: '/tmp/file1',
      operation: 'add',
      fromUserAction: true
    })

    const wrapper = mount(TestComponent)
    await nextTick()

    expect(wrapper.vm.isItemProcessing('doc1')).toBe(true)
    expect(wrapper.vm.isItemProcessing('doc2')).toBe(false)

    wrapper.unmount()
  })

  test('isBaseProcessing returns correct status', async () => {
    const { onProcessItemStart } = useDocRepoImportStore()
    
    onProcessItemStart({
      uuid: 'doc1',
      baseId: 'base1',
      type: 'file',
      origin: '/tmp/file1',
      operation: 'add',
      fromUserAction: true
    })

    const wrapper = mount(TestComponent)
    await nextTick()

    expect(wrapper.vm.isBaseProcessing('base1')).toBe(true)
    expect(wrapper.vm.isBaseProcessing('base2')).toBe(false)

    wrapper.unmount()
  })

  // Note: Event handler tests would require triggering actual window.api events
  // The current implementation registers closures in onMounted that are hard to test in isolation
  // Coverage for event handlers is obtained through integration/E2E tests
  // The main logic covered here is:
  // - Initialization (isProcessing=false, queueLength=0, activeBases=[])
  // - Event listener registration/unregistration
  // - Processing of current queue item on mount
  // - Helper functions isItemProcessing and isBaseProcessing
})

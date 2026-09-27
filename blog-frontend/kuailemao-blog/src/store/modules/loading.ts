import {defineStore} from 'pinia';
import {shallowRef} from 'vue';

const useLoadingStore = defineStore('loading', () => {
    const isLoading = shallowRef<boolean>(false)

    function hide(){
        isLoading.value = false
    }
    function show(){
        isLoading.value = true
    }

    return {
        isLoading,
        hide,
        show
    }
})

export default useLoadingStore;

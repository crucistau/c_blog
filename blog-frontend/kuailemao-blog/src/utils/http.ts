// 封装axios
import axios, {AxiosError, AxiosInstance, InternalAxiosRequestConfig} from 'axios'
import {ElMessage} from "element-plus"
import NProgress from 'nprogress';
import 'nprogress/nprogress.css';
import {Jwt_Prefix} from "@/const/Jwt";
import {GET_TOKEN} from "@/utils/auth.ts";
import useLoadingStore from "@/store/modules/loading.ts";
import {REQUEST_LOADING_PATH} from "@/utils/enum.ts";

// 创建axios实例
const http: AxiosInstance = axios.create({
    baseURL: import.meta.env.VITE_APP_BASE_API ?? '/', // api的base_url
    timeout: 60000, // 请求超时时间
    headers: {
        'Content-Type': 'application/json;charset=UTF-8'
    }
})

const env = import.meta.env
const firstRequestPaths = new Set<string>(); // 保留每个路径只在首次请求时显示全屏加载的规则
const pendingLoadingRequests = new Set<InternalAxiosRequestConfig>();

/** 成功、失败与取消都释放对应请求；重复路径的普通请求不影响首次加载计数。 */
function finishRequestLoading(config?: InternalAxiosRequestConfig) {
    if (config && pendingLoadingRequests.delete(config) && pendingLoadingRequests.size === 0) {
        useLoadingStore().hide();
    }
    if (pendingLoadingRequests.size === 0) NProgress.done();
}

// request拦截器
http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    let url = config?.url;
    if (url?.startsWith(import.meta.env.VITE_MUSIC_BASE_API)){
        config.baseURL = "";
    }
    let matchingPath = REQUEST_LOADING_PATH.find(path => url?.startsWith(path));

    if (!(url?.startsWith(env.VITE_YIYAN_API)) || matchingPath) {
        if (matchingPath && !firstRequestPaths.has(matchingPath)) { // 仅在第一次请求时
            firstRequestPaths.add(matchingPath);
            pendingLoadingRequests.add(config);
            if (pendingLoadingRequests.size === 1) useLoadingStore().show();
            NProgress.start();
        } else NProgress.start();
    }


    config.headers['X-Client-Type'] = 'Frontend'
    // 请求头添加token
    if (GET_TOKEN() == null) return config
    config.headers['Authorization'] = Jwt_Prefix + GET_TOKEN()

    return config
}, error => {
    return Promise.reject(error)
})

// response拦截器
http.interceptors.response.use(
    (response) => {
        finishRequestLoading(response.config);

        if(response.data.code === 1012){
            ElNotification({
                title: '账号已被封禁',
                message: response.data.msg,
                type: 'warning',
            })
        }

        return response.data
    },
    (error: AxiosError) => {
        finishRequestLoading(error.config);
        let message = error.message;
        if (message == "Network Error") {
            message = "后端接口连接异常";
        } else if (message.includes("timeout")) {
            message = "系统接口请求超时";
        } else if (message.includes("Request failed with status code")) {
            message = "系统接口" + message.substring(message.length - 3) + "异常";
        }
        if (!error?.config?.url?.startsWith("https://v1.hitokoto.cn")) {
            ElMessage.error(message)
        }
        return Promise.reject(error.response)
    }
)


export default http




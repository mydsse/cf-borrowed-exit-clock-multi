[English](README.md) | **简体中文**

# cf-borrowed-exit-clock-multi

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-orange?logo=cloudflare&logoColor=white)
![Workers](https://img.shields.io/badge/Workers-JavaScript-yellow?logo=javascript&logoColor=black)
![VLESS](https://img.shields.io/badge/Protocol-VLESS-blue)
![Regions](https://img.shields.io/badge/Regions-247-green)

> [cf-borrowed-exit-clock](https://github.com/mydsse/cf-borrowed-exit-clock) 的多地区合一升级版：
> **一个 Pages 项目，多个地区。** 在一个 `PROXYIPS` 变量里填多个落地
> 域名，Worker 自动按地区生成节点。

## 和单地区版的区别

| | 单地区版 | 多地区合一版（本仓库） |
|---|---|---|
| 项目数量 | 一个地区一个项目 | **一个项目全搞定** |
| 变量 | `PROXYIP=jp.xxxx.com` | `PROXYIPS=jp.xxxx.com,us.xxxx.com,tw.xxxx.com` |
| 节点路径 | `/` | `/jp`、`/us`、`/tw`（按地区） |
| 订阅 | 一个节点 | 一次返回全部地区节点 |
| 主页 | 该地区的时钟 | 顶部地区按钮，点哪个切哪个的时钟和地标背景 |

加地区 = 在 `PROXYIPS` 里多加一个域名，不用改代码、不用新建项目。
每个域名的前缀必须是国家简称（`jp.`、`us.`、`tw.`……），用自己域名
时 DNS 灰云 CNAME 指向代理池，也可以直接填池子域名。

## 部署

1. 新建 Cloudflare Pages 项目，名字中性一点，
   比如 `my-clock-all-a1b2c3`，用 **Direct Upload**。
2. 首次部署前，先在生产环境填好变量：

   | 变量 | 值 |
   |---|---|
   | `UUID` | 用 v2rayN / v2ray 生成一个 |
   | `PROXYIPS` | 多个落地域名逗号隔开，如 `jp.xxxx.com,us.xxxx.com,tw.xxxx.com` |
   | `SUB_TOKEN` | 订阅路径口令，如 `Ab12Cd34` |

3. 把 `_worker.js` + `index.html` 打包 zip 上传，**只部署一次**，
   不要反复改变量重新部署。
4. 打开主页：顶部一排地区按钮，点哪个看哪个地区的时钟、时区和地标背景。
5. 订阅：`https://<项目>.pages.dev/<SUB_TOKEN>`
   一次返回全部地区节点，别名 = 国旗 + 中文地区名。

## 客户端注意

- 路径按地区区分（`/jp` 等），订阅里已经带好。
- UDP 关掉（只支持 TCP）。
- 验证出口地区打开 `https://www.cloudflare.com/cdn-cgi/trace`，
  看 `loc=` 是否对应地区。非 Cloudflare 站点可能走 WARP 出口，属正常。

## 说明

- 247 个地区自动识别（名称、国旗、时区）；68 个有地标背景，
  其余自动用风景图。
- 落地出口是第三方池子机器，会轮换。池子挂了改自己域名的
  CNAME 指向即可，不用动项目。
- 和一地区一项目相比：管理简单很多，但单点故障、所有节点共用
  一个域名，特征稍明显。

const NOTICES = [
  {
    label: 'Privacy',
    title: 'Privacy Policy · 隐私政策',
    paragraphs: [
      '本站为个人展示与创作网站，无需注册或登录即可浏览。',
      '本站目前不主动收集访客提交的个人资料，不使用广告追踪或用于用户画像的分析工具。',
      '网站托管及网络基础设施服务商可能出于网络安全、服务运行与故障排查等目的处理 IP 地址、访问日志及其他必要的技术信息。',
      '如果您通过电子邮件与我联系，相关信息将用于沟通及处理您的来信。',
      '本站可能包含指向第三方网站或平台的链接，相关平台的数据处理行为适用其各自的隐私政策。',
      '如有隐私相关问题，请联系 Jemma@jemmayum.com。',
      '最后更新：2026 年 12 月。',
    ],
  },
  {
    label: 'Copyright & Credits',
    title: 'Copyright & Credits · 版权与素材声明',
    paragraphs: [
      '本站为 JEMMAYUM 的个人网站，用于展示个人创作、技术实验、项目记录与思想随笔。',
      '除另有注明外，本站原创文字、故事、人物设定及其他依法享有著作权的原创内容，其相关权利由创作者保留。',
      '未经许可，请勿超出法律允许的范围复制、转载、改编或进行商业使用。',
      '本站使用的第三方字体、开源代码、图片、音频及其他素材，遵循其各自的授权协议。',
      '如有版权或素材授权方面的问题，请联系 Jemma@jemmayum.com。',
    ],
  },
  {
    label: 'AI Disclosure',
    title: 'AI Disclosure · 人工智能协作说明',
    paragraphs: [
      '人工智能是我日常学习、创作与技术探索的重要协作工具。',
      '本站的程序开发、视觉设计、文字整理及部分创作内容，可能涉及人工智能辅助或生成。',
      '我负责提出创作构想、设计需求、选择方案、测试与迭代，并对最终发布的内容进行审阅。',
      '本站展示的部分技术项目仍处于个人实验或原型阶段，其功能、稳定性与适用范围可能存在局限。',
    ],
  },
];

export function createLegalNotice() {
  const footer = document.createElement('footer');
  footer.className = 'legal-footer';
  footer.innerHTML = '<small>© 2026 JEMMAYUM. All rights reserved.</small><nav aria-label="网站声明"></nav>';
  const navigation = footer.querySelector('nav');
  const dialog = document.createElement('dialog');
  dialog.className = 'legal-dialog';
  dialog.setAttribute('aria-labelledby', 'legal-dialog-title');
  dialog.innerHTML = '<div class="legal-dialog-header"><h2 id="legal-dialog-title"></h2><button type="button" aria-label="关闭声明">×</button></div><div class="legal-dialog-body"></div>';
  const title = dialog.querySelector('h2');
  const body = dialog.querySelector('.legal-dialog-body');
  const closeButton = dialog.querySelector('button');
  function open(notice) {
    title.textContent = notice.title;
    body.replaceChildren(...notice.paragraphs.map((copy) => {
      const paragraph = document.createElement('p');
      paragraph.textContent = copy;
      return paragraph;
    }));
    dialog.showModal();
  }
  NOTICES.forEach((notice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = notice.label;
    button.addEventListener('click', () => open(notice));
    navigation.append(button);
  });
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  return { footer, dialog, dispose() { if (dialog.open) dialog.close(); footer.remove(); dialog.remove(); } };
}

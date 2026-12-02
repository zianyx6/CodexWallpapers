const upstream = new URL(document.getElementById('repository').href);
const form = document.getElementById('submission');
form.addEventListener('submit', event => {
  event.preventDefault();
  const input = document.getElementById('fork-name');
  const fork = input.value.trim();
  if (!/^[a-z\d-]+\/[a-z\d_.-]+$/i.test(fork)) return;
  const [owner, repo] = fork.split('/');
  if (['.', '..'].includes(repo)) return;
  const review = event.submitter?.value === 'review';
  const destination = review
    ? new URL(upstream.pathname + '/compare/main...' + owner + ':' + repo + ':main?expand=1', upstream)
    : new URL('/' + owner + '/' + repo + '/upload/main/wallpapers', upstream);
  window.open(destination.href, '_blank', 'noopener,noreferrer');
  document.getElementById('status').textContent = review
    ? '在 GitHub 页面确认目标为原仓库的 main 分支，再提交 Pull Request。'
    : '在 GitHub 上传并提交文件后，回到这里创建 PR。';
});

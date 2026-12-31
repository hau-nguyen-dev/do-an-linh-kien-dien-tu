// Máy chủ SMTP giả dùng trong kiểm thử: nói đúng giao thức, không gửi email ra ngoài.
import net from 'node:net';

const decodeBase64 = (text) => Buffer.from(text, 'base64').toString('utf8');

function parseMail(to, raw) {
  const [head, ...body] = raw.split('\r\n\r\n');
  const html = decodeBase64(body.join('').replace(/\r\n/g, ''));
  const subject = head.match(/^Subject: =\?UTF-8\?B\?(.+)\?=$/m);
  return {
    to,
    subject: subject ? decodeBase64(subject[1]) : '',
    html,
    code: html.match(/>(\d{6})</)?.[1] ?? null, // mã OTP, nếu có
  };
}

/** `onMail` nhận từng thư; `shouldReject(to)` trả true thì máy chủ từ chối người nhận (mã 550). */
export function startMockSmtpServer({ port, onMail, shouldReject = () => false }) {
  const server = net.createServer((socket) => {
    let buf = '';
    let state = 'cmd';
    let to = '';
    const reply = (text) => socket.write(`${text}\r\n`);

    const handleLine = (line) => {
      if (state === 'auth_user') { state = 'auth_pass'; return reply('334 UGFzc3dvcmQ6'); }
      if (state === 'auth_pass') { state = 'cmd'; return reply('235 2.7.0 Authentication successful'); }
      if (/^EHLO/i.test(line)) return reply('250-mock.smtp.local\r\n250 AUTH LOGIN');
      if (/^AUTH LOGIN/i.test(line)) { state = 'auth_user'; return reply('334 VXNlcm5hbWU6'); }
      if (/^RCPT TO:/i.test(line)) {
        to = line.match(/<([^>]+)>/)?.[1] || '';
        if (shouldReject(to)) return reply('550 5.1.1 rejected by mock');
        return reply('250 OK');
      }
      if (/^DATA/i.test(line)) { state = 'data'; return reply('354 End data with <CR><LF>.<CR><LF>'); }
      if (/^QUIT/i.test(line)) { reply('221 Bye'); return socket.end(); }
      return reply('250 OK');
    };

    reply('220 mock.smtp.local ESMTP ready');
    socket.on('error', () => {}); // máy khách đóng kết nối đột ngột khi thư bị từ chối
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      while (true) {
        const terminator = state === 'data' ? '\r\n.\r\n' : '\r\n';
        const end = buf.indexOf(terminator);
        if (end === -1) return;
        const text = buf.slice(0, end);
        buf = buf.slice(end + terminator.length);
        if (state === 'data') {
          state = 'cmd';
          onMail(parseMail(to, text));
          reply('250 2.0.0 OK queued');
        } else {
          handleLine(text);
        }
      }
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

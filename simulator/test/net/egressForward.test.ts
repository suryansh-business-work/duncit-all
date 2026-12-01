import http from 'node:http';
import net from 'node:net';
import { text } from 'node:stream/consumers';
import { describe, expect, it } from 'vitest';
import { LOCAL, startProxy, type RunningProxy } from '../helpers/proxy.ts';
import { listen } from '../helpers/server.ts';

interface Reply {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

/** One plain http request sent the way a browser sends it to a proxy: the whole address on the request line. */
function through(proxy: RunningProxy, url: string, options: http.RequestOptions = {}, body = ''): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port: proxy.port, path: url, agent: false, ...options }, (response) => {
      text(response).then((answer) => resolve({ status: Number(response.statusCode), headers: response.headers, body: answer }), reject);
    });
    request.once('error', reject);
    request.end(body);
  });
}

const refusal = { status: 403, body: 'Blocked by the simulator' };

describe('a plain http request', () => {
  it('reaches a local application as it was sent, under the application’s own host', async () => {
    const port = await listen(
      http.createServer((req, res) => {
        text(req).then(
          (body) => {
            res.writeHead(201, { 'content-type': 'text/plain', 'x-app': 'local' });
            res.end(`${req.method} ${req.url} ${req.headers.host} ${req.headers['x-trace']} ${body}`);
          },
          () => res.destroy(),
        );
      }),
    );
    const proxy = await startProxy();
    const reply = await through(proxy, `http://${LOCAL}:${port}/pods?page=2`, { method: 'POST', headers: { 'x-trace': 't1' } }, 'hello');
    expect(reply).toMatchObject({ status: 201, body: `POST /pods?page=2 ${LOCAL}:${port} t1 hello` });
    expect(reply.headers['x-app']).toBe('local');
    expect(proxy.decisions).toEqual([{ host: LOCAL, port, allowed: true, reason: 'ALLOWED' }]);
  });

  it('is refused when private networks are off: its port is not https', async () => {
    const proxy = await startProxy({ allowPrivateNetwork: false });
    await expect(through(proxy, `http://${LOCAL}/`)).resolves.toMatchObject(refusal);
    expect(proxy.decisions).toEqual([{ host: LOCAL, port: 80, allowed: false, reason: 'PORT' }]);
  });

  it('is refused to a host that is not allowed', async () => {
    const proxy = await startProxy();
    await expect(through(proxy, 'http://evil.test/')).resolves.toMatchObject(refusal);
    expect(proxy.decisions).toEqual([{ host: 'evil.test', port: 80, allowed: false, reason: 'HOST' }]);
  });

  it.each([
    ['a page asking the proxy itself', '/etc/passwd'],
    ['another scheme', `ftp://${LOCAL}/file`],
    ['https, which must tunnel', `https://${LOCAL}/`],
  ])('is refused for %s, without looking at the host', async (_what, url) => {
    const proxy = await startProxy();
    await expect(through(proxy, url)).resolves.toMatchObject(refusal);
    expect(proxy.decisions).toEqual([]);
  });

  it('is refused when nothing listens there', async () => {
    const gone = net.createServer();
    const port = await listen(gone);
    await new Promise<void>((resolve) => {
      gone.close(() => resolve());
    });
    const proxy = await startProxy();
    await expect(through(proxy, `http://${LOCAL}:${port}/`)).resolves.toMatchObject(refusal);
  });

  it.each([
    ['resets the connection', (socket: net.Socket) => socket.resetAndDestroy()],
    ['closes the connection', (socket: net.Socket) => socket.destroy()],
  ])('fails, rather than hang, when the application %s in the middle of its answer', async (_how, drop) => {
    const port = await listen(
      net.createServer((socket) => {
        socket.on('error', () => undefined);
        socket.once('data', () => {
          socket.write('HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\nhalf');
          setTimeout(() => drop(socket), 30);
        });
      }),
    );
    const proxy = await startProxy();
    await expect(through(proxy, `http://${LOCAL}:${port}/`)).rejects.toThrow(/aborted|ECONNRESET|socket hang up|premature/i);
  });
});

// Ready-to-run programs for the playground. Each one shows one idea and is fun to change.
export const EXAMPLES = [
  { id: 'hello', t: 'Say hello', say: 'Reads your name from the keyboard and greets you.', try: 'Change the greeting, or ask for your age too.', stdin: 'Dhaka\n', code: `program hello
    implicit none
    character(len=40) :: name

    print *, 'What is your name?'
    read(*,'(a)') name
    print *, 'Hello, ', trim(name), '! Welcome to Fortran.'
end program hello
` },
  { id: 'table', t: 'Multiplication table', say: 'A do loop and a format that lines the numbers up.', try: 'Type a different number in the Input tab.', stdin: '7\n', code: `program table
    implicit none
    integer :: n, i

    print *, 'Which table?'
    read(*,*) n
    do i = 1, 10
        print '(i3, a, i2, a, i4)', n, ' x ', i, ' = ', n*i
    end do
end program table
` },
  { id: 'mandel', t: 'Draw the Mandelbrot set', say: 'Complex numbers and two nested loops draw a fractal with characters.', try: 'Change maxit, or the characters in shade.', stdin: '', code: `program mandelbrot
    implicit none
    integer, parameter :: maxit = 40
    character(len=*), parameter :: shade = ' .:-=+*#%@'
    complex :: c, z
    integer :: row, col, k
    character(len=70) :: line

    do row = 0, 23
        do col = 0, 69
            c = cmplx(-2.2 + col*0.045, -1.15 + row*0.1)
            z = (0.0, 0.0)
            do k = 1, maxit
                z = z*z + c
                if (abs(z) > 2.0) exit
            end do
            line(col+1:col+1) = shade(1 + mod(k, 10):1 + mod(k, 10))
            if (k > maxit) line(col+1:col+1) = '@'
        end do
        print '(a)', line
    end do
end program mandelbrot
` },
  { id: 'pi', t: 'Find pi with random darts', say: 'Throw random points at a square; the share inside the circle gives pi.', try: 'More darts get closer to 3.14159.', stdin: '100000\n', code: `program darts
    implicit none
    integer :: n, i, inside
    real(8) :: x, y

    print *, 'How many darts?'
    read(*,*) n
    inside = 0
    do i = 1, n
        call random_number(x)
        call random_number(y)
        if (x*x + y*y <= 1d0) inside = inside + 1
    end do
    print '(a, f10.6)', 'pi is about ', 4d0*inside/n
    print '(a, f10.6)', 'real pi     ', 4d0*atan(1d0)
end program darts
` },
  { id: 'dice', t: 'Roll two dice 6000 times', say: 'An array counts each total and prints a bar chart of stars.', try: 'Why is 7 the most common total?', stdin: '', code: `program dice
    implicit none
    integer :: count(2:12) = 0, i, a, b
    real :: r

    do i = 1, 6000
        call random_number(r); a = 1 + int(6*r)
        call random_number(r); b = 1 + int(6*r)
        count(a + b) = count(a + b) + 1
    end do
    do i = 2, 12
        print '(i3, i6, 2x, a)', i, count(i), repeat('*', count(i)/25)
    end do
end program dice
` },
  { id: 'primes', t: 'Primes with a sieve', say: 'The sieve of Eratosthenes crosses out multiples in a logical array.', try: 'Find all primes below 1000.', stdin: '100\n', code: `program sieve
    implicit none
    integer :: n, i
    logical, allocatable :: prime(:)

    print *, 'Primes up to?'
    read(*,*) n
    allocate(prime(n))
    prime = .true.
    prime(1) = .false.
    do i = 2, int(sqrt(real(n)))
        if (prime(i)) prime(i*i::i) = .false.
    end do
    print '(10i6)', pack([(i, i = 1, n)], prime)
    print '(a, i0, a)', 'That is ', count(prime), ' primes.'
end program sieve
` },
  { id: 'wave', t: 'Plot a sine wave', say: 'Turns a function into a picture: one row per x, a star at sin(x).', try: 'Plot cos(x) or sin(2x) instead.', stdin: '', code: `program wave
    implicit none
    integer :: i, col
    real :: x

    do i = 0, 24
        x = i * 6.2832 / 24
        col = 1 + nint(20 * (1 + sin(x)))
        print '(f5.2, 1x, a)', x, repeat(' ', col - 1) // '*'
    end do
end program wave
` },
  { id: 'quad', t: 'Solve a quadratic', say: 'Reads a, b, c on one line and handles real and complex roots.', try: 'Try 1 2 5 for complex roots.', stdin: '1 -3 2\n', code: `program quadratic
    implicit none
    real :: a, b, c, d

    print *, 'Type a, b, c for ax^2 + bx + c = 0'
    read(*,*) a, b, c
    d = b*b - 4*a*c
    if (d >= 0) then
        print *, 'x1 =', (-b + sqrt(d)) / (2*a)
        print *, 'x2 =', (-b - sqrt(d)) / (2*a)
    else
        print *, 'Complex roots:', cmplx(-b, sqrt(-d)) / (2*a), 'and its conjugate'
    end if
end program quadratic
` },
  { id: 'fib', t: 'Fibonacci and the golden ratio', say: 'Each term is the sum of the two before; their ratio settles at 1.618.', try: 'Ask for 50 terms. The ratio stops changing.', stdin: '20\n', code: `program fibonacci
    implicit none
    integer :: n, i
    integer(8) :: a, b, t

    print *, 'How many terms?'
    read(*,*) n
    a = 1; b = 1
    do i = 1, n
        print '(i4, i14, f12.7)', i, a, real(b, 8) / a
        t = a + b; a = b; b = t
    end do
end program fibonacci
` },
];

// share links: #/play?code=...&in=... (base64url of UTF-8 text)
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
export const shareUrl = (code, stdin) => `${location.origin}${location.pathname}#/play?code=${b64(code)}${stdin && stdin.trim() ? '&in=' + b64(stdin) : ''}`;
export function readShared(hash) {
  const q = hash.split('?')[1]; if (!q) return null;
  const u = new URLSearchParams(q), c = u.get('code');
  try { return c ? { code: unb64(c), stdin: u.get('in') ? unb64(u.get('in')) : '' } : null; } catch { return null; }
}

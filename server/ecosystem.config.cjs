module.exports = {
  apps: [
    {
      name: 'medidesk-api',
      script: 'src/index.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '250M',
      env: { NODE_ENV: 'production' },
    },
  ],
};
